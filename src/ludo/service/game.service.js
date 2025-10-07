// services/gameService.js
const crypto = require('crypto');
const redis = require('../config/redis');
const GameRoom = require('../models/LudoPlay');
const GameResult = require('../models/GameResult');
const mongoose = require('mongoose');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');

// helper: advance to next player's id
function getNextPlayer(players, currentUser) {
  const idx = players.findIndex(id => id === currentUser);
  if (idx === -1) return players[0];
  return players[(idx + 1) % players.length];
}

async function rollDiceService(userId, roomId) {
  const stateKey = `room:${roomId}:state`;
  // validate turn
  const turn = await redis.hget(stateKey, 'turn');
  if (!turn) throw new Error('Room not found or not running');
  if (turn !== String(userId)) throw new Error('Not your turn');

  // generate dice 1..6
  const dice = crypto.randomInt(1,7);
  await redis.hset(stateKey, 'lastDice', dice);

  // If dice is 6 -> same player's extra move; else next turn will be set by move operation (or we can set tentative)
  return { dice };
}

// Lua script for atomic move/cut
const MOVE_LUA = `
-- ARGV[1] = userId
-- ARGV[2] = tokenIndex (number)
-- KEYS[1] = stateKey
-- KEYS[2] = tokensKey
-- KEYS[3] = scoresKey

local userId = ARGV[1]
local tokenIndex = tonumber(ARGV[2])

local state = redis.call('HGETALL', KEYS[1])
if not state then return {err="no_state"} end

local stateMap = {}
for i=1,#state,2 do stateMap[state[i]] = state[i+1] end

if stateMap['status'] ~= 'running' then return {err="game_not_running"} end
if stateMap['turn'] ~= userId then return {err="not_your_turn"} end
local lastDice = tonumber(stateMap['lastDice'])
if not lastDice then return {err="no_dice"} end

local tokensJson = redis.call('GET', KEYS[2])
if not tokensJson then return {err="no_tokens"} end

local tokens = cjson.decode(tokensJson)
local playerTokens = tokens[userId]
if not playerTokens then return {err="no_player_tokens"} end

local oldPos = playerTokens[tokenIndex+1] -- Lua 1-indexed
if oldPos == nil then return {err="bad_token_index"} end

if oldPos == -1 and lastDice ~= 6 then return {err="cannot_open_without_6"} end

local newPos
if oldPos == -1 then newPos = 1
else newPos = oldPos + lastDice end

if newPos > 56 then return {err="invalid_move_exceed_56"} end

-- apply move
playerTokens[tokenIndex+1] = newPos
tokens[userId] = playerTokens

-- compute cut: find victims (could be multiple if same pos)
local victims = {}
for uid, tarr in pairs(tokens) do
  if uid ~= userId then
    for i=1,#tarr do
      if tarr[i] == newPos then
        -- cut victim token
        local victimOld = tarr[i]
        tarr[i] = -1
        tokens[uid] = tarr
        table.insert(victims, {uid, i-1, victimOld}) -- return victim user, tokenIndex (0-based), oldPos
      end
    end
  end
end

-- recompute scores
local scores = {}
for uid, tarr in pairs(tokens) do
  local s = 0
  for i=1,#tarr do
    if tarr[i] ~= -1 then s = s + tarr[i] end
  end
  scores[uid] = s
end

-- set next turn
local playersJson = stateMap['players'] or '[]'
local players = cjson.decode(playersJson)
local nextTurn = stateMap['turn']
if lastDice ~= 6 then
  -- find next in players
  local found = -1
  for i=1,#players do if players[i] == userId then found = i break end end
  if found == -1 then nextTurn = players[1]
  else
    local nxt = found + 1
    if nxt > #players then nxt = 1 end
    nextTurn = players[nxt]
  end
end

-- write back
redis.call('SET', KEYS[2], cjson.encode(tokens))
redis.call('SET', KEYS[3], cjson.encode(scores))
redis.call('HSET', KEYS[1], 'turn', nextTurn)
-- keep lastDice until next roll

-- return result table
return cjson.encode({
  userId = userId,
  tokenIndex = tokenIndex,
  oldPos = oldPos,
  newPos = newPos,
  victims = victims,
  scores = scores,
  nextTurn = nextTurn
})
`

async function moveTokenService(userId, roomId, tokenIndex) {
  const stateKey = `room:${roomId}:state`;
  const tokensKey = `room:${roomId}:tokens`;
  const scoresKey = `room:${roomId}:scores`;

  // Execute Lua script atomically
  const res = await redis.eval(MOVE_LUA, 3, stateKey, tokensKey, scoresKey, String(userId), String(tokenIndex));
  if(!res) throw new Error('unexpected_redis_response');

  // If res is error encoded as string starting with "-" or redis error, handle
  if (typeof res === 'string' && res.startsWith('ERR')) {
    throw new Error(res);
  }

  // res is JSON string per script
  const parsed = JSON.parse(res);
  if(parsed.err) throw new Error(parsed.err);

  // return structured result
  return parsed;
}

/* Endgame & Payout simplified (synchronous - should be called when game ends)
   winner selection: highest score
   payout: transfer prizePool to winner wallet using MongoDB transaction (atomic)
*/
async function endGameAndPayout(roomId, io /* optional socket.io */) {
  // load tokens & scores from redis
  const tokensKey = `room:${roomId}:tokens`;
  const scoresKey = `room:${roomId}:scores`;
  const tokensJSON = await redis.get(tokensKey);
  const scoresJSON = await redis.get(scoresKey);
  const tokens = tokensJSON ? JSON.parse(tokensJSON) : {};
  const scores = scoresJSON ? JSON.parse(scoresJSON) : {};

  // compute winner (highest score). Tie: pick earliest player in room order or handle split
  const room = await GameRoom.findOne({ roomId });
  if (!room) throw new Error('room missing');

  let bestUser = null, bestScore = -Infinity;
  for (const p of room.players) {
    const uid = String(p.user);
    const s = scores[uid] || 0;
    if (s > bestScore) { bestScore = s; bestUser = uid; }
  }

  // persist GameResult
  const playersResult = room.players.map(p => ({
    user: p.user,
    finalTokens: tokens[String(p.user)] || [-1,-1,-1,-1],
    score: scores[String(p.user)] || 0
  }));

  const gameResult = await GameResult.create({
    roomId: room.roomId,
    players: playersResult,
    prizePool: room.prizePool,
    winner: bestUser,
    endedAt: new Date()
  });

  // payout: atomic MongoDB transaction
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    // find/create wallet
    const WalletModel = Wallet;
    let wallet = await WalletModel.findOne({ user: bestUser }).session(session);
    if (!wallet) {
      wallet = await WalletModel.create([{ user: bestUser, balance: 0 }], { session });
      wallet = wallet[0];
    }
    const prize = room.prizePool; // server fee already deducted earlier (if you do)
    wallet.balance += prize;
    await wallet.save({ session });

    // create transaction log
    await Transaction.create([{
      user: bestUser,
      amount: prize,
      type: 'PAYOUT',
      meta: { roomId: room.roomId }
    }], { session });

    // mark room finished
    room.status = 'finished';
    room.result = { winner: bestUser, scores: playersResult.map(p => ({ user: p.user, score: p.score })) };
    await room.save({ session });

    await session.commitTransaction();
    session.endSession();
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    throw err;
  }

  // notify via socket
  if (io) {
    io.to(roomId).emit('game_ended', { winner: bestUser, scores: playersResult });
  }

  return { winner: bestUser, scores: playersResult };
}

module.exports = {
  rollDiceService,
  moveTokenService,
  endGameAndPayout
};
