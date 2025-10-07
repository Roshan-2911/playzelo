import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  username: { type: String, unique: true, index: true },
  email:    { type: String, unique: true, sparse: true },
  password: { type: String, required: true },
  dob: { type: Date },
  country: { type: String },
  address: { type: String },
  city: { type: String },
  profileImage: { type: String },
  score: { type: Number, default: 0 },
  blocked: { type: Boolean, default: false },
 
}, { timestamps: true });

userSchema.pre('save', async function(next){
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.compare = function(pw){
  return bcrypt.compare(pw, this.password);
};

export default mongoose.model('User', userSchema);
