import mongoose from 'mongoose';

const birdSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  betAmount: { type: Number, required: true },
  initialShots: { type: Number, required: true },  // required field!
  shotsLeft: { type: Number, required: true },
  isActive: { type: Boolean, default: true },
  totalWon: { type: Number, default: 0 },
}, { timestamps: true });
 
export default mongoose.model('BirdSession', birdSessionSchema);
