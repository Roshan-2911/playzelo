import mongoose from 'mongoose';

const withdrawalSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  amount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['PENDING','APPROVED','REJECTED','PAID','FAILED'], default: 'PENDING', index: true },
  reason: { type: String },
  meta:   { type: Object, default: {} },
  extRef: { type: String, index: true }, // payout provider id
}, { timestamps: true });

export default mongoose.model('Withdrawal', withdrawalSchema);
