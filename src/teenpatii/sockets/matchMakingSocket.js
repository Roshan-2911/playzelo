const { findOrCreateRoom, addPlayerToRoom, removePlayerFromRoom } = require("../teenpatii/sockets/matchMaker");
const Room = require("../teenpatii/models/Room");

module.exports = function (io) {
  io.on("connection", (socket) => {
    console.log("Socket connected:", socket.id);

    // Player asks to join a random room
    socket.on("join_random_room", async (data, ack) => {
      // data: { userId, name, maxPlayers? }
      try {
        const maxPlayers = data.maxPlayers || 4;
        const room = await findOrCreateRoom(maxPlayers);
        const updated = await addPlayerToRoom(room.roomId, { userId: data.userId, socketId: socket.id, name: data.name });
        socket.join(updated.roomId);

        // notify players in room about joined list
        io.to(updated.roomId).emit("room_update", { roomId: updated.roomId, players: updated.players, status: updated.status });

        // If room now playing -> send game-start with initial game data
        if (updated.status === "playing") {
          const gameSeed = Date.now(); // example
          updated.metadata = updated.metadata || {};
          updated.metadata.gameSeed = gameSeed;
          await updated.save();

          io.to(updated.roomId).emit("game_start", {
            roomId: updated.roomId,
            players: updated.players,
            metadata: updated.metadata
          });
        }

        ack && ack({ ok: true, room: updated.roomId });
      } catch (err) {
        console.error("join_random_room error:", err);
        ack && ack({ ok: false, message: err.message });
      }
    });

    // Player join specific room by id (invite)
    socket.on("join_room", async (data, ack) => {
      // data: { userId, name, roomId }
      try {
        const room = await Room.findOne({ roomId: data.roomId });
        if (!room) {
          return ack && ack({ ok: false, message: "Room not found" });
        }
        const updated = await addPlayerToRoom(data.roomId, { userId: data.userId, socketId: socket.id, name: data.name });
        socket.join(data.roomId);
        io.to(data.roomId).emit("room_update", { roomId: updated.roomId, players: updated.players, status: updated.status });

        if (updated.status === "playing") {
          updated.metadata = updated.metadata || {};
          updated.metadata.gameSeed = Date.now();
          await updated.save();
          io.to(updated.roomId).emit("game_start", { roomId: updated.roomId, players: updated.players, metadata: updated.metadata });
        }
        ack && ack({ ok: true });
      } catch (err) {
        console.error("join_room error:", err);
        ack && ack({ ok: false, message: err.message });
      }
    });

    // Player leaves
    socket.on("leave_room", async (data) => {
      // data: { roomId }
      try {
        const room = await removePlayerFromRoom(data.roomId, socket.id);
        socket.leave(data.roomId);
        if (room) {
          io.to(data.roomId).emit("room_update", { roomId: room.roomId, players: room.players, status: room.status });
        } else {
          // room deleted
          io.to(data.roomId).emit("room_removed", { roomId: data.roomId });
        }
      } catch (err) {
        console.error("leave_room error:", err);
      }
    });

    // handle disconnect
    socket.on("disconnect", async () => {
      console.log("Socket disconnected:", socket.id);
      // find any rooms containing this socket and remove
      try {
        const rooms = await Room.find({ "players.socketId": socket.id });
        for (const r of rooms) {
          const updated = await removePlayerFromRoom(r.roomId, socket.id);
          if (updated) {
            io.to(r.roomId).emit("room_update", { roomId: updated.roomId, players: updated.players, status: updated.status });
          } else {
            io.to(r.roomId).emit("room_removed", { roomId: r.roomId });
          }
        }
      } catch (err) {
        console.error("disconnect cleanup error:", err);
      }
    });

    // Optional: fetch list of waiting rooms (for lobby)
    socket.on("list_waiting_rooms", async (ack) => {
      const waiting = await Room.find({ status: "waiting" }).select("roomId players maxPlayers").lean().limit(50);
      ack && ack(waiting);
    });
  });
};
