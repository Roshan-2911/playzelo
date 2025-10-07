import mongoose from "mongoose";

const ludoSchema = new mongoose.Schema({
  roomId: { type: String, unique: true },
  players: [{
    userId: mongoose.Schema.Types.ObjectId,
    color: String,
    isBot: { type: Boolean, default: false },
    tokens: [Number],
  }],

  type: { type: String, enum: ['2p', '4p'], default: '4p' }, // ADD THIS
  isBotGame: { type: Boolean, default: false }, // whether any bot is present

  paid: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

  entryFee: { type: Number, required: true },
  winPrize: { type: Number, required: true },

  activeIndex: { type: Number, default: 0 },

  status: {
    type: String,
    enum: ['waiting', 'ready', 'playing', 'completed', 'started'], // ✅ Add 'started'
    default: 'waiting'
  },

  safeSquares: {
    type: [Number],
    default: [0, 8, 13, 21, 26, 34, 39, 47]
  },

  diceValue: { // ✅ Add this field to store dice result
    type: Number,
    default: null
  },

  winner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  history: [{ // optional match history
    winner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    date: { type: Date, default: Date.now }
  }]
});


export default mongoose.model('Ludo', ludoSchema);