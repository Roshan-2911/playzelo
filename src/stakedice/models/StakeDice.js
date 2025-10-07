import mongoose from 'mongoose';
const diceStakeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  betAmount: Number,
  multiplier: { type: Number, default: 1 },
  winnings: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});
 
export default mongoose.model('DiceStake', diceStakeSchema);