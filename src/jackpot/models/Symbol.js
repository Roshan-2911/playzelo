import mongoose from 'mongoose';

const symbolSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin'},
  name: { type: String, required: true }, // e.g., '777', 'respin', etc.
  symbol: { type: String, required: true }, // image file name
  multiplier: { type: Number, required: true }, // e.g., 3, 2.75, etc.
  weight: { type: Number, required: true } // for probability control
});
 
export default mongoose.model('Symbol', symbolSchema);