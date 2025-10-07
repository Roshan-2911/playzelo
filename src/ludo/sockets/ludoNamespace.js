import { acquireLock, releaseLock } from "../utils/redisLock.js";
import GameRoom from "../models/LudoPlay.js";
import User from "../../common/models/User.js";
import redis from "../../testing/redis/redis.js";

const WIN_POS = 56;
const SAFE_SQUARES = [1, 9, 14, 22, 27, 35, 40, 48];

export default function registerLudoNamespace(io) {
  const nsp = io.of("/ludo");

  nsp.on("connection", (socket) => {
    const userId = socket.handshake.auth?.userId;
    if (!userId) {
      socket.emit("error", "Unauthorized");
      return socket.disconnect();
    }

    console.log(`🔗 User ${userId} connected to /ludo`);

    // --- helper: safe emit to room
    const emitRoom = (roomId, event, payload) => {
      try { nsp.to(roomId).emit(event, payload); } catch(e) { console.error("emit error", e); }
    };

    // --- JOIN ROOM
    socket.on("joinRoom", async ({ roomId }) => {
      try {
        if (!roomId) return socket.emit("error", "roomId required");

        const room = await GameRoom.findOne({ roomId });
        if (!room) return socket.emit("error", "Room not found");

        socket.join(roomId);

        const tokensKey = `room:${roomId}:tokens`;
        const scoresKey = `room:${roomId}:scores`;
        const stateKey = `room:${roomId}:state`;

        // Init redis state if missing (fast ops)
        const exists = await redis.exists(tokensKey);
        if (!exists) {
          const tokensObj = {};
          const scoresObj = {};
          const players = room.players.map(p => p.userId.toString());
          for (const p of room.players) {
            tokensObj[p.userId.toString()] = p.tokens || [-1, -1, -1, -1];
            scoresObj[p.userId.toString()] = p.score || 0;
          }
          await Promise.all([
            redis.set(tokensKey, JSON.stringify(tokensObj)),
            redis.set(scoresKey, JSON.stringify(scoresObj)),
            redis.hSet(stateKey, {
              turn: players[0],
              status: room.status || "waiting",
              players: JSON.stringify(players),
              safeSquares: JSON.stringify(SAFE_SQUARES),
            })
          ]);
        }

        const tokens = JSON.parse(await redis.get(tokensKey));
        const scores = JSON.parse(await redis.get(scoresKey));
        const state = await redis.hGetAll(stateKey);

        emitRoom(roomId, "playerJoined", { roomId, userId, tokens, scores, state });
      } catch (err) {
        console.error("joinRoom error:", err);
        socket.emit("error", "Failed to join room");
      }
    });

    // --- ROLL DICE
    socket.on("rollDice", async ({ roomId }) => {
      const stateKey = `room:${roomId}:state`;
      const lockKey = `room:${roomId}:lock`;
      let lockId = null;

      try {
        lockId = await acquireLock(redis, lockKey, 3000);
        if (!lockId) return socket.emit("error", "Server busy, try again");

        const state = await redis.hGetAll(stateKey);
        if (!state || state.turn !== String(userId)) {
          return socket.emit("error", "Not your turn");
        }

        const dice = Math.floor(Math.random() * 6) + 1;
        await redis.hSet(stateKey, "lastDice", String(dice));

        emitRoom(roomId, "diceRolled", { userId, dice });
      } catch (err) {
        console.error("rollDice error:", err);
        socket.emit("error", "Dice roll failed");
      } finally {
        if (lockId) await releaseLock(redis, lockKey, lockId);
      }
    });

    // --- MOVE TOKEN
    socket.on("moveToken", async ({ roomId, tokenIndex }) => {
      const tokensKey = `room:${roomId}:tokens`;
      const scoresKey = `room:${roomId}:scores`;
      const stateKey = `room:${roomId}:state`;
      const lockKey = `room:${roomId}:lock`;
      let lockId = null;

      try {
        // validation
        if (typeof tokenIndex !== "number") return socket.emit("error", "tokenIndex must be number");

        lockId = await acquireLock(redis, lockKey, 5000);
        if (!lockId) return socket.emit("error", "Server busy, try again");

        // load small state
        const [state, tokensJson, scoresJson] = await Promise.all([
          redis.hGetAll(stateKey),
          redis.get(tokensKey),
          redis.get(scoresKey),
        ]);

        if (!state || state.turn !== String(userId)) {
          return socket.emit("error", "Not your turn");
        }

        const dice = parseInt(state.lastDice || "0", 10);
        if (!dice) return socket.emit("error", "Roll the dice first");

        const tokens = tokensJson ? JSON.parse(tokensJson) : {};
        const scores = scoresJson ? JSON.parse(scoresJson) : {};

        const playerTokens = tokens[userId];
        if (!playerTokens) return socket.emit("error", "Player not in room");

        if (tokenIndex < 0 || tokenIndex >= playerTokens.length) return socket.emit("error", "Invalid tokenIndex");

        const oldPos = playerTokens[tokenIndex];
        let newPos = oldPos;

        // move rules
        if (oldPos === -1) {
          if (dice !== 6) return socket.emit("error", "Need a 6 to bring token out");
          // compute start index from DB player's metadata (fast single query)
          const dbRoom = await GameRoom.findOne({ roomId }, { players: 1 });
          const playerMeta = dbRoom.players.find(p => p.userId.toString() === String(userId));
          const startIndex = (playerMeta && playerMeta.startIndex) ? playerMeta.startIndex : 0;
          newPos = startIndex;
        } else {
          newPos = oldPos + dice;
          if (newPos > WIN_POS) {
            // disallow overshoot (or implement bounce rule)
            return socket.emit("error", "Invalid move: exceeds finish");
          }
        }

        // update token locally
        playerTokens[tokenIndex] = newPos;
        tokens[userId] = playerTokens;

        // handle capture (not on safe squares)
        const safeSquares = JSON.parse(state.safeSquares || JSON.stringify(SAFE_SQUARES));
        const captures = [];
        if (!safeSquares.includes(newPos)) {
          for (const [otherId, arr] of Object.entries(tokens)) {
            if (otherId === String(userId)) continue;
            for (let i = 0; i < arr.length; i++) {
              if (arr[i] === newPos) {
                arr[i] = -1; // sent home
                captures.push({ victimId: otherId, victimTokenIndex: i });
                // simple scoring: attacker +dice, victim -pos (customize as rules)
                scores[userId] = (scores[userId] || 0) + dice;
                scores[otherId] = Math.max(0, (scores[otherId] || 0) - newPos);
              }
            }
            tokens[otherId] = arr;
          }
        } else {
          // no capture; add movement score
          scores[userId] = (scores[userId] || 0) + dice;
        }

        // check finish token logic (mark token as finished if reaches WIN_POS)
        if (newPos === WIN_POS) {
          // you can track finished tokens count via scores or separate structure
          // here we just ensure position equals WIN_POS
          playerTokens[tokenIndex] = WIN_POS;
        }

        // compute next turn
        const players = JSON.parse(state.players || "[]");
        let nextTurn = state.turn;
        if (dice !== 6) {
          const idx = players.indexOf(String(userId));
          nextTurn = players[(idx + 1) % players.length];
        }

        // persist small state quickly (atomic-ish)
        await Promise.all([
          redis.set(tokensKey, JSON.stringify(tokens)),
          redis.set(scoresKey, JSON.stringify(scores)),
          redis.hSet(stateKey, "turn", String(nextTurn)),
          redis.hDel(stateKey, "lastDice"),
        ]);

        // record move for replay (fast)
        const moveEntry = { by: userId, tokenIndex, oldPos, newPos, dice, captures, at: Date.now() };
        await redis.rPush(`room:${roomId}:moves`, JSON.stringify(moveEntry));

        // release lock before heavy DB writes
        await releaseLock(redis, lockKey, lockId);
        lockId = null; // mark released

        // broadcast move once
        emitRoom(roomId, "tokenMoved", { move: moveEntry, tokens, scores, nextTurn });

        // check winning condition AFTER releasing lock — do DB updates async (not blocking lock)
        const playerAllHome = tokens[userId].every(p => p === WIN_POS);
        if (playerAllHome) {
          (async () => {
            try {
              const roomDoc = await GameRoom.findOne({ roomId });
              if (!roomDoc) return;
              roomDoc.status = "finished";
              roomDoc.winner = userId;
              await roomDoc.save();

              const winner = await User.findById(userId);
              if (winner) {
                winner.wallet += (roomDoc.winPrize || 0);
                await winner.save();
              }

              emitRoom(roomId, "gameEnded", { winner: userId, wallet: winner?.wallet ?? null });
            } catch (e) {
              console.error("persist win error", e);
            }
          })();
        }

      } catch (err) {
        console.error("moveToken error:", err);
        // if still holding lock, release it
        if (lockId) await releaseLock(redis, lockKey, lockId);
        socket.emit("error", "Move failed");
      }
    });

    // --- leave / disconnect
    socket.on("leaveRoom", ({ roomId }) => socket.leave(roomId));
    socket.on("disconnect", () => console.log(`❌ User ${userId} disconnected from /ludo`));
  });
}
