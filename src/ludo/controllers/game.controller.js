import User from '../../common/models/User.js';
import GameRoom from '../models/LudoPlay.js';
import { isSafeSquare,SAFE_SQUARES, START_SQUARES, getDistance } from '../utils/gameUtils.js';
import { v4 as uuidv4 } from 'uuid';
console.log(isSafeSquare(9)); 
console.log(START_SQUARES.red); 
console.log(getDistance(55, 2));
// ✅ Unified auto match for 2P/4P
export const autoMatchGeneral = async (req, res) => {
  try {
    const userId = req.user.id;
    const { entryFee, winPrize, type = '4p' } = req.body;
 
    if (!entryFee || !winPrize) {
      return res.status(400).json({ error: 'Entry fee and win prize are required' });
    }
 
    const playerLimit = type === '2p' ? 2 : 4;
 
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
 
    if (user.wallet < entryFee) {
      return res.status(400).json({ error: 'Insufficient wallet balance' });
    }
 
    let room = await GameRoom.findOne({
      entryFee,
      winPrize,
      status: 'waiting',
      type,
    }).where('players').elemMatch({}).orFail().catch(() => null);
 
    if (!room) {
      const roomId = 'PLAY' + uuidv4().slice(0, 5) + 'ROOM';
      room = new GameRoom({
        roomId,
        entryFee, 
        winPrize,
        players: [],
        status: 'waiting',
        activeIndex: 0,
        safeSquares: [1, 9, 14, 22, 27, 35, 40, 48],
        type,
      });
    }
 
    if (room.players.some(p => p.userId.toString() === userId)) {
      return res.status(400).json({ error: 'User already joined this room' });
    }
 
    if (room.players.length >= playerLimit) {
      return res.status(400).json({ error: 'Room is full' });
    }
 
    user.wallet -= entryFee;
    await user.save();
 
    const colors = ['red', 'green', 'blue', 'yellow'];
    const assignedColors = room.players.map(p => p.color);
    const availableColors = colors.filter(c => !assignedColors.includes(c));
    const assignedColor = availableColors[Math.floor(Math.random() * availableColors.length)];
 
    room.players.push({
      userId: user._id,
      color: assignedColor, // 🔁 Fixed: use assignedColor
      tokens: [-1, -1, -1, -1],
    });
 
    // ✅ Start game if full
    if (room.players.length === playerLimit) {
      room.status = 'started';
      room.activeIndex = 0;
      room.startTime = Date.now();
 
      // ✅ ADD TIMER LOGIC HERE
      setTimeout(async () => {
        const roomNow = await GameRoom.findOne({ roomId: room.roomId });
        if (roomNow && roomNow.status !== 'finished') {
          roomNow.status = 'finished';
          await roomNow.save();
          io.to(room.roomId).emit('gameTimeout', { message: 'Time up! Game ended.' });
        }
      }, room.timeoutDuration || 10 * 60 * 1000); // 10 minutes
    }
 
    await room.save();
    await room.populate('players.userId', 'username wallet');
 
    res.json({
      success: true,
      message: `Joined room ${room.roomId}`,
      roomId: room.roomId,
      status: room.status,
      players: room.players.map(p => ({
        userId: p.userId._id,
        username: p.userId.username,
        wallet: p.userId.wallet,
        color: p.color,
        tokens: p.tokens,
      })),
    });
  } catch (error) {
    console.error('Auto-match error:', error);
    res.status(500).json({ error: 'Auto-matching failed' });
  }
};

// ✅ Fetch room info
export const roomInfo = async (req, res) => {
  try {
    const { roomId } = req.params;
    const room = await GameRoom.findOne({ roomId }).populate('players.userId', 'username wallet');
    if (!room) return res.status(404).json({ error: 'Room not found' });

    res.json({
      roomId: room.roomId,
      entryFee: room.entryFee,
      winPrize: room.winPrize,
      status: room.status,
      activeIndex: room.activeIndex,
      players: room.players.map(p => ({
        userId: p.userId._id,
        username: p.userId.username,
        wallet: p.userId.wallet,
        color: p.color,
        tokens: p.tokens,
      })),
    });
  } catch (err) {
    console.error('Room info error:', err);
    res.status(500).json({ error: 'Failed to fetch room info' });
  }
};

// ✅ Roll dice (check for turn)
export const rollDice = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;

    const room = await GameRoom.findOne({ roomId });
    if (!room.players[room.activeIndex]) {
      return res.status(400).json({ error: "Invalid active player" });
    }

    const currentPlayer = room.players[room.activeIndex];
    if (currentPlayer.userId.toString() !== userId) {
      return res.status(400).json({ error: "Not your turn" });
    }

    // 🎲 Dice roll
    const dice = Math.floor(Math.random() * 6) + 1;
    room.diceValue = dice;

    let message = "Roll complete";

    if (dice === 6) {
      // increment consecutive six count
      currentPlayer.sixCount = (currentPlayer.sixCount || 0) + 1;

      if (currentPlayer.sixCount >= 3) {
        // 🚫 skip turn after 3 consecutive sixes
        currentPlayer.sixCount = 0;
        room.activeIndex = (room.activeIndex + 1) % room.players.length;
        message = "Three 6s in a row! Turn passed to next player.";
      } else {
        message = "You got an extra turn!";
      }
    } else {
      // reset six count and move to next player
      currentPlayer.sixCount = 0;
      room.activeIndex = (room.activeIndex + 1) % room.players.length;
    }

    await room.save();

    res.json({
      success: true,
      dice,
      nextPlayer: room.players[room.activeIndex].userId,
      message,
    });
  } catch (err) {
    console.error("Dice roll error:", err);
    res.status(500).json({ error: "Failed to roll dice" });
  }
};


// ✅ Move token
export const moveToken = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { tokenIndex } = req.body;
    const userId = req.user.id;
 
    const room = await GameRoom.findOne({ roomId });
    if (!room) return res.status(404).json({ error: 'Room not found' });
 
    const player = room.players.find(p => p.userId.toString() === userId.toString());
    if (!player) return res.status(404).json({ error: 'Player not found' });
 
    const currentPlayer = room.players[room.activeIndex];
    if (currentPlayer.userId.toString() !== userId.toString()) {
      return res.status(400).json({ error: 'Not your turn' });
    }
 
    const dice = room.diceValue;
    if (!dice) return res.status(400).json({ error: 'Roll the dice first' });
 
    const tokens = player.tokens;
    const startIndex = START_SQUARES[player.color];
    const WIN_POSITION = 57; // or whatever constant you use
 
    // ✅ 1. Find movable tokens
    const movable = [];
    for (let i = 0; i < tokens.length; i++) {
      const pos = tokens[i];
      if (pos === WIN_POSITION) continue;
      if (pos === -1 && dice === 6) movable.push(i);
      else if (pos >= 0 && pos + dice <= WIN_POSITION) movable.push(i);
    }
 
    if (!movable.length) {
      // ❗ Skip turn if no valid move
      room.diceValue = null;
      room.activeIndex = (room.activeIndex + 1) % room.players.length;
      await room.save();
      return res.status(400).json({ error: 'No valid move' });
    }
 
    // ✅ 2. Select token to move
    const selectedTokenIndex = tokenIndex !== undefined ? tokenIndex : movable[0];
    if (!movable.includes(selectedTokenIndex)) {
      return res.status(400).json({ error: 'Invalid token selection' });
    }
 
    const oldPos = tokens[selectedTokenIndex];
    let newPos;
 
    if (oldPos === -1 && dice === 6) {
      tokens[selectedTokenIndex] = startIndex;
      newPos = startIndex;
    } else {
      newPos = oldPos + dice;
      tokens[selectedTokenIndex] = newPos;
    }
 
    // ✅ 3. Add score
    player.score = (player.score || 0) + dice;
 
    // ✅ 4. Handle capture
    let captured = null;
    if (!SAFE_SQUARES.includes(newPos)) {
      for (const otherPlayer of room.players) {
        if (otherPlayer.userId.toString() === userId.toString()) continue;
 
        for (let j = 0; j < otherPlayer.tokens.length; j++) {
          if (otherPlayer.tokens[j] === newPos) {
            // Calculate capture distance
            const capturedStart = START_SQUARES[otherPlayer.color];
            const attackerGain = Math.abs(newPos - startIndex);
            const capturedLoss = Math.abs(newPos - capturedStart);
 
            // Adjust scores
            player.score += attackerGain;
            otherPlayer.score = Math.max(0, (otherPlayer.score || 0) - capturedLoss);
 
            // Reset captured token
            otherPlayer.tokens[j] = -1;
 
            captured = { capturedUser: otherPlayer.userId, capturedToken: j };
            break;
          }
        }
        if (captured) break;
      }
    }
 
    // ✅ 5. Win check
    // if (tokens.every(pos => pos === WIN_POSITION)) {
    //   room.status = 'finished';
    //   room.winner = userId;
 
    //   const user = await User.findById(userId);
    //   user.wallet += room.winPrize;
    //   await user.save();
    // }
 
    // ✅ 5. Win check
if (tokens.every(pos => pos === WIN_POSITION)) {
  room.status = 'finished';
  room.winner = userId;
 
  // ✅ Add bonus score: +56 for each token that reached WIN_POSITION
  const finishedTokenCount = tokens.filter(pos => pos === WIN_POSITION).length;
  player.score = (player.score || 0) + (56 * finishedTokenCount); // ✅ Bonus scoring logic added
 
  // ✅ Credit prize to winner
  const user = await User.findById(userId);
  user.wallet += room.winPrize;
  await user.save();
}
 
 




    // ✅ 6. Turn handling
    if (dice !== 6 || tokens.every(pos => pos === WIN_POSITION)) {
      // Pass turn unless dice is 6 (unless game ends)
      room.activeIndex = (room.activeIndex + 1) % room.players.length;
    }
 
    room.diceValue = null;
    await room.save();
 
    const nextPlayer = room.players[room.activeIndex];
 
    // ✅ 7. Respond
    res.json({
      success: true,
      moved: true,
      movedTokenIndex: selectedTokenIndex,
      newPos,
      captured,
      currentPlayer: {
        userId: player.userId,
        color: player.color,
        tokens: player.tokens,
        score: player.score,
      },
      nextPlayer: {
        userId: nextPlayer.userId,
        color: nextPlayer.color,
      },
      dice,
      gameOver: room.status === 'finished',
      winner: room.winner || null,
    });
 
  } catch (err) {
    console.error('Move token error:', err);
    res.status(500).json({ error: 'Failed to move token' });
  }
};
export const declareWinner = async (req, res) => {
  const { roomId } = req.params;
 
  try {
    const room = await GameRoom.findOne({ roomId });
    if (!room) return res.status(404).json({ message: 'Room not found' });
 
    const winnerId = room.winner;
 
    // ✅ Check if winner is set
    if (!winnerId) return res.status(400).json({ message: 'No winner declared in this room yet' });
 
    // ✅ Check if winner is a valid player
    const isValidWinner = room.players.some(p => p.userId.toString() === winnerId.toString());
    if (!isValidWinner) {
      return res.status(400).json({ message: 'Winner is not a player in this room' });
    }
 
    // ✅ Find and credit winner
    const winnerUser = await User.findById(winnerId);
    if (!winnerUser) return res.status(404).json({ message: 'Winner user not found' });
 
    winnerUser.wallet += room.winPrize;
    await winnerUser.save();
 
    // ✅ Ensure room is marked finished
    if (room.status !== 'finished') {
      room.status = 'finished';
      await room.save(); // 💾 Save updated room status
    }
 
    return res.json({
      message: 'Winner declared and prize credited.',
      winner: {
        userId: winnerUser._id,
        username: winnerUser.username,
        wallet: winnerUser.wallet,
      },
    });
  } catch (err) {
    console.error('Error declaring winner:', err);
    return res.status(500).json({ message: 'Error declaring winner' });
  }
};
 
// 🎯 Timer Based Auto Game Exit
export const exitGameAfterTimer = async (roomId, io) => {
  setTimeout(async () => {
    const room = await GameRoom.findOne({ roomId });
    if (!room || room.status === 'finished') return;
 
    room.status = 'timeout';
    room.winner = null;
    await room.save();
 
    io.to(roomId).emit('gameTimeout', { message: 'Game ended due to timeout' });
  }, 15 * 60 * 1000); // 15 minutes
};
 
// 🎯 Handle Capture & Score Update
export const handleTokenCapture = async ({ room, attackerId, victimId, captureIndex }) => {
  const attacker = room.players.find(p => p.userId.toString() === attackerId.toString());
  const victim = room.players.find(p => p.userId.toString() === victimId.toString());
  if (!attacker || !victim) return;
 
  const attackerStart = START_SQUARES[attacker.color];
  const victimStart = START_SQUARES[victim.color];
 
  const attackerScore = captureIndex - attackerStart;
  const victimPenalty = captureIndex - victimStart;
 
  attacker.score = (attacker.score || 0) + (attackerScore > 0 ? attackerScore : 0);
  victim.score = (victim.score || 0) - (victimPenalty > 0 ? victimPenalty : 0);
 
  await room.save();
};