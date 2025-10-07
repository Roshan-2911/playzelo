import mongoose from "mongoose";

const txnSchema = new mongoose.Schema(
  {
    userId: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User", 
      required: true, 
      index: true 
    },
    type: {
      type: String,
      enum: ["DEPOSIT", "WITHDRAW", "GAME_BET", "GAME_WIN", "COMMISSION", "ADJUST"],
      required: true,
      index: true,
    },
    amount: { 
      type: Number, 
      required: true, 
      min: [0, "Amount must be positive"] 
    },
    balanceBefore: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },

    game: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "Game", 
      index: true,
      default: null 
    },

    // Flexible meta info (e.g. txnId from payment gateway, IP address, etc.)
    meta: { 
      type: Map, 
      of: mongoose.Schema.Types.Mixed, 
      default: {} 
    },
  },
  { timestamps: true }
);

// ✅ Compound index (common query: user + recent transactions)
txnSchema.index({ userId: 1, createdAt: -1 });

// ✅ Pre-save hook to validate balance
txnSchema.pre("save", function (next) {
  if (this.balanceAfter < 0) {
    return next(new Error("Balance cannot be negative"));
  }
  next();
});

export default mongoose.model("Transaction", txnSchema);
