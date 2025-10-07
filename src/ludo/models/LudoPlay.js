import mongoose from "mongoose";

const ludoPlaySchema = new mongoose.Schema({
  roomId: { type: String, unique: true },
  players: [{
    userId: mongoose.Schema.Types.ObjectId,
    color: String,
    isBot: { type: Boolean, default: false },
    tokens: [Number],
    score: { type: Number, default: 0 },
    sixCount: { type: Number, default: 0 }
  }],

  type: { type: String, enum: ['2p', '4p'], default: '4p' }, 
  isBotGame: { type: Boolean, default: false },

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

  diceValue: {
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
  }],
  startTime: { type: Date, default: Date.now },
  timeoutDuration: { type: Date, default: null },
});


export default mongoose.model('LudoPlay', ludoPlaySchema);