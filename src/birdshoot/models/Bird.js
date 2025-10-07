import mongoose from 'mongoose';

const birdSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  birdImage: {
    type: String,
    required: true
  },
  multiplier: {
    type: Number,
    required: true
  },
  probability: {
    type: Number,
    required: true
  }
}, { timestamps: true });
 
export default mongoose.model('Bird', birdSchema);