import mongoose from "mongoose";

const kycSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  fullName: { type: String, required: true },
  dob: { type: Date, required: true },

  aadhaarNumber: { type: String, match: /^\d{12}$/, unique: true, sparse: true },
  panNumber: { type: String, match: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, unique: true, sparse: true },
  bankAccount: { type: String, minlength: 9, maxlength: 18 },
  ifscCode: { type: String, match: /^[A-Z]{4}0[A-Z0-9]{6}$/ },
  
  status: { type: String, enum: ["pending", "verified", "rejected"], default: "pending" },
  remarks: { type: String },
}, { timestamps: true });

export default mongoose.model("KYC", kycSchema);
