import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  seat: Number,
  isPacked: { type: Boolean, default: false },
  isSeen:   { type: Boolean, default: false },
  lastBet:  { type: Number, default: 0 },
  socketId: { type: String }
  
}, { _id:false });

const tableSchema = new mongoose.Schema({
  players: [playerSchema],
  bootAmount: { type: Number, default: 1 },
  minPlayers: { type: Number, default: 3 },
  maxPlayers: { type: Number, default: 6 },
  potValue: { type: Number, default: 20 },
  status: { type: String, enum: ['waiting','running','finished'], default:'waiting' },
  currentTurnSeat: { type: Number, default: 0 },
  lastBetAmount: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('Table', tableSchema);
