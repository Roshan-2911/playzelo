const mongoose = require('mongoose');
const gameResultSchema = new mongoose.Schema({
  roomId: String,
  players: [{ user: {type: mongoose.Schema.Types.ObjectId, ref:'User'}, finalTokens: [Number], score: Number }],
  prizePool: Number,
  winner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  endedAt: Date
});
module.exports = mongoose.model('GameResult', gameResultSchema);
