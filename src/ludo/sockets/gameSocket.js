import { acquireLock, releaseLock } from "../utils/redisLock.js";
import GameRoom from "../models/LudoPlay.js"; // your GameRoom model
import User from "../../common/models/User.js";
import redis from "../../testing/redis/redis.js";

export default function registerGameSocket(io) {
  io.on("connection", (socket) => {
    const userId = socket.handshake.auth?.userId;
    if (!userId) {
      // optionally disconnect or keep for unauthenticated watchers
      socket.emit("error", "Unauthenticated socket, please login");
    }

    socket.on("joinRoom", async ({ roomId }) => {
      try {
        const room = await GameRoom.findOne({ roomId });
        if (!room) return socket.emit("error", "Room not found");

        socket.join(roomId);

        // populate redis initial state if not already
        const tokensKey = `room:${roomId}:tokens`;
        const scoresKey = `room:${roomId}:scores`;
        const stateKey = `room:${roomId}:state`;

        const tokensExists = await redis.exists(tokensKey);
        if (!tokensExists) {
          const tokensObj = {};
          const scoresObj = {};
          const players = room.players.map(p => p.userId.toString());
          for (const p of room.players) {
            tokensObj[p.userId.toString()] = p.tokens || [-1,-1,-1,-1];
            scoresObj[p.userId.toString()] = p.score || 0;
          }
          await redis.set(tokensKey, JSON.stringify(tokensObj));
          await redis.set(scoresKey, JSON.stringify(scoresObj));
          await redis.hset(stateKey, "turn", players[0], "status", room.status || 'waiting', "players", JSON.stringify(players));
        }

        // notify current room state
        const tokens = JSON.parse(await redis.get(tokensKey));
        const scores = JSON.parse(await redis.get(scoresKey));
        const stateHash = await redis.hgetall(stateKey);

        io.to(roomId).emit("playerJoined", { roomId, userId, tokens, scores, state: stateHash });
      } catch (err) {
        console.error("joinRoom err", err);
        socket.emit("error", "Failed to join room");
      }
    });

    // Roll dice - socket event
    socket.on("rollDice", async ({ roomId }) => {
      try {
        const stateKey = `room:${roomId}:state`;
        const lockKey = `room:${roomId}:lock`;
        const lockId = await acquireLock(redis, lockKey, 3000);
        if (!lockId) {
          return socket.emit("error", { message: "Try again" });
        }

        const state = await redis.hgetall(stateKey);
        if (!state || state.turn !== String(userId)) {
          await releaseLock(redis, lockKey, lockId);
          return socket.emit("error", { message: "Not your turn" });
        }

        const dice = Math.floor(Math.random() * 6) + 1;
        await redis.hset(stateKey, "lastDice", String(dice));

        // release lock quickly; moves are separate atomic ops
        await releaseLock(redis, lockKey, lockId);

        io.to(roomId).emit("diceRolled", { userId, dice });
      } catch (err) {
        console.error("rollDice err", err);
        socket.emit("error", "Failed to roll dice");
      }
    });

    // Move token - atomic with lock
    socket.on("moveToken", async ({ roomId, tokenIndex }) => {
      const lockKey = `room:${roomId}:lock`;
      const stateKey = `room:${roomId}:state`;
      const tokensKey = `room:${roomId}:tokens`;
      const scoresKey = `room:${roomId}:scores`;

      const lockId = await acquireLock(redis, lockKey, 5000);
      if (!lockId) return socket.emit("error", { message: "Server busy. Try again." });

      try {
        const state = await redis.hgetall(stateKey);
        if (!state) throw new Error("state missing");
        if (state.turn !== String(userId)) throw new Error("Not your turn");
        const dice = parseInt(state.lastDice || "0", 10);
        if (!dice) throw new Error("Roll dice first");

        // load tokens & scores
        const tokens = JSON.parse(await redis.get(tokensKey));
        const scores = JSON.parse(await redis.get(scoresKey));
        if (!tokens || !scores) throw new Error("tokens/scores missing");

        const playerTokens = tokens[userId];
        if (!playerTokens) throw new Error("Player not in room");

        const oldPos = playerTokens[tokenIndex];
        // Move logic: if closed (-1) only open on 6, else add dice, enforce <=56
        let newPos;
        if (oldPos === -1) {
          if (dice !== 6) throw new Error("Token closed; need a 6 to come out");
          newPos = /* compute start square index from DB room */ null;
          // we will load the GameRoom for start index
          const dbRoom = await GameRoom.findOne({ roomId });
          const playerMeta = dbRoom.players.find(p => p.userId.toString() === String(userId));
          const startIndex = playerMeta.startIndex ?? playerMeta.start ?? 1; // adapt to your model
          newPos = startIndex;
        } else {
          newPos = oldPos + dice;
          if (newPos > 56) {
            // invalid move, skip
            await releaseLock(redis, lockKey, lockId);
            return socket.emit("invalidMove", { message: "Move exceeds board" });
          }
        }

        // Update token
        playerTokens[tokenIndex] = newPos;
        tokens[userId] = playerTokens;

        // Capture logic
        let captures = [];
        // Check other players for tokens on newPos (and not in safe squares)
        const SAFE_SQUARES = JSON.parse(state.safeSquares || "[]"); // you can also store safe squares in state
        if (!SAFE_SQUARES.includes(newPos)) {
          for (const [otherId, arr] of Object.entries(tokens)) {
            if (otherId === String(userId)) continue;
            for (let i = 0; i < arr.length; i++) {
              if (arr[i] === newPos) {
                // capture: reset other token
                const victimOld = arr[i];
                arr[i] = -1;
                tokens[otherId] = arr;
                // score adjustments: attacker +attackerGain, victim -victimLoss
                const attackerGain = Math.max(0, Math.abs(newPos - (parseInt(state.startIndexMap ? JSON.parse(state.startIndexMap)[userId] : "0")) ));
                const victimLoss = Math.max(0, Math.abs(victimOld - (parseInt(state.startIndexMap ? JSON.parse(state.startIndexMap)[otherId] : "0")) ));
                scores[userId] = (scores[userId] || 0) + attackerGain;
                scores[otherId] = Math.max(0, (scores[otherId] || 0) - victimLoss);
                captures.push({ victimId: otherId, victimTokenIndex: i, victimOld });
              }
            }
          }
        }

        // update score for movement if needed
        scores[userId] = (scores[userId] || 0) + dice;

        // next turn logic
        const players = JSON.parse(state.players || "[]");
        let nextTurn = state.turn;
        if (dice !== 6) {
          const idx = players.findIndex(id => id === String(userId));
          nextTurn = players[(idx + 1) % players.length];
        }

        // save back to redis
        await redis.set(tokensKey, JSON.stringify(tokens));
        await redis.set(scoresKey, JSON.stringify(scores));
        await redis.hset(stateKey, "turn", String(nextTurn));
        await redis.hdel(stateKey, "lastDice"); // clear dice

        // append move to moves list for replay if desired
        const moveEntry = {
          by: userId,
          tokenIndex,
          oldPos,
          newPos,
          dice,
          captures,
          at: Date.now()
        };
        await redis.rpush(`room:${roomId}:moves`, JSON.stringify(moveEntry));

        // release lock
        await releaseLock(redis, lockKey, lockId);

        // broadcast to room
        io.to(roomId).emit("tokenMoved", { roomId, move: moveEntry, tokens, scores, nextTurn });

        // Check winning: if player tokens all 56 -> mark end in Mongo and notify
        const allHome = tokens[userId].every(p => p === 56);
        if (allHome) {
          // persist result to mongo and credit wallet
          const dbRoom = await GameRoom.findOne({ roomId });
          dbRoom.status = "finished";
          dbRoom.winner = userId;
          await dbRoom.save();

          // credit wallet (atomic ideally)
          const winner = await User.findById(userId);
          winner.wallet += dbRoom.winPrize;
          await winner.save();

          io.to(roomId).emit("gameEnded", { roomId, winner: { userId, wallet: winner.wallet } });
        }

      } catch (err) {
        console.error("moveToken error", err);
        socket.emit("error", err.message || "move failed");
      } finally {
        // ensure lock removed in case of unexpected errors (we use releaseLock earlier)
      }
    });

    socket.on("leaveRoom", ({ roomId }) => {
      socket.leave(roomId);
    });

    socket.on("disconnect", () => {
      console.log("Socket disconnected:", socket.id);
    });
  });
}
