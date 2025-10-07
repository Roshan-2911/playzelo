import mongoose from 'mongoose';

const recordSchema = new mongoose.Schema({
  userId: mongoose.Schema.Types.ObjectId,
  birdType: String,
  betAmount: Number,
  multiplier: Number,
  shotsUsed: Number,
  wonAmount: Number,
  createdAt: { type: Date, default: Date.now }
});
 
export default mongoose.model('BirdRecord', recordSchema);