const mongoose = require("mongoose");
const RoomSchema = new mongoose.Schema({
  roomId: { type: String, required: true, unique: true },
  players: [
    {
      userId: String,
      socketId: String,
      name: String,
      status: { type: String, enum: ["connected","disconnected","bot"], default: "connected" },
      joinedAt: Date
    }
  ],
  maxPlayers: { type: Number, default: 4 },
  status: { type: String, enum: ["waiting","playing","finished"], default: "waiting" },
  createdAt: { type: Date, default: Date.now },
  startedAt: Date,
  metadata: Object
});
module.exports = mongoose.model("Room", RoomSchema);
