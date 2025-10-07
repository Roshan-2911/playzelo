const { v4: uuidv4 } = require("uuid");
const Room = require("../models/Room");

/**
 * Try to find an existing waiting room (status=waiting) with space.
 * If none found, create a new room.
 * Return room document (Mongoose).
 */
async function findOrCreateRoom(maxPlayers = 4) {
  // Try to find a waiting room with space
  let room = await Room.findOne({ status: "waiting", maxPlayers: maxPlayers }).where("players").size({ $lt: maxPlayers });
  // Note: size query with $lt not supported; use filter
  if (!room) {
    // Safer: find one with players.length < maxPlayers using aggregation or simpler: findMany and filter in JS
    const candidates = await Room.find({ status: "waiting", maxPlayers: maxPlayers }).lean().limit(20);
    room = candidates.find(r => (r.players?.length || 0) < maxPlayers);
  }
  if (!room) {
    // create new room
    const newRoom = new Room({
      roomId: "room_" + uuidv4().slice(0, 8),
      players: [],
      maxPlayers,
      status: "waiting",
      metadata: {}
    });
    room = await newRoom.save();
  } else {
    // if it was plain object due to .lean(), re-fetch or update to Mongoose doc
    if (!room._id) room = await Room.findOne({ roomId: room.roomId });
  }
  return room;
}

/**
 * Add player to room (atomic-ish)
 */
async function addPlayerToRoom(roomId, player) {
  const room = await Room.findOne({ roomId });
  if (!room) throw new Error("Room not found");
  if (room.status !== "waiting") throw new Error("Room not available");
  if ((room.players?.length || 0) >= room.maxPlayers) throw new Error("Room full");

  room.players.push({
    userId: player.userId,
    socketId: player.socketId,
    name: player.name || "",
    joinedAt: new Date()
  });

  // If room is now full -> set to playing and set startedAt
  if (room.players.length === room.maxPlayers) {
    room.status = "playing";
    room.startedAt = new Date();
    // optionally set metadata.gameSeed = ...
  }

  await room.save();
  return room;
}

/**
 * Remove player from room
 */
async function removePlayerFromRoom(roomId, socketIdOrUserId) {
  const room = await Room.findOne({ roomId });
  if (!room) return null;
  room.players = room.players.filter(p => p.socketId !== socketIdOrUserId && p.userId !== socketIdOrUserId);
  // If no players left -> delete room
  if (room.players.length === 0) {
    await Room.deleteOne({ roomId });
    return null;
  } else {
    // if players < max and was playing, you may want to set status back to waiting or handle disconnect rules
    if (room.status === "playing" && room.players.length < room.maxPlayers) {
      room.status = "waiting"; // or keep playing with replaced bots / allow reconnection
    }
    await room.save();
    return room;
  }
}

module.exports = {
  findOrCreateRoom,
  addPlayerToRoom,
  removePlayerFromRoom
};
