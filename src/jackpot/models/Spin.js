import mongoose from 'mongoose';

const spinSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  betAmount: { type: Number, required: true },
  result: [String], 
  win: { type: Boolean, required: true },
  payout: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now }
});
 
export default mongoose.model('Spin', spinSchema);
