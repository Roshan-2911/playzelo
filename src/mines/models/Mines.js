import mongoose from "mongoose";

const minesSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  betAmount: { type: Number, required: true },
  minesCount: { type: Number, required: true },
  board: { type: [String], default: [] },
  revealed: { type: [Number], default: [] }, 
  status: { type: String, enum: ["ongoing", "won", "lost", "cashedout"], default: "ongoing" },
  profit: { type: Number, default: 0 },
    //  Naya field
  cashoutAmount: { type: Number, default: 0 },
  mode: { type: String, enum: ["auto", "admin"], default: "auto" }, // game mode
  forcedResult: { type: String, enum: ["win", "lose", null], default: null }, // admin override
    //  New fields added
  safePicks: { type: Number, default: 0 }, // Tracks number of safe picks
 
  //  Extra Admin Controls
  nextClick: { type: String, enum: ["boom", "safe", null], default: null }, // force next click
  forceCashout: { type: Number, default: null }, // Xx multiplier
  defaultMines: { type: Number, default: null },
  boardSeed: { type: String, default: null },
 
  payoutConfig: {
    maxMultiplier: { type: Number, default: 7 },
    baseGainA: { type: Number, default: 0.18 },
    riskGainB: { type: Number, default: 0.45 },
    bonusSafe: { type: Number, default: 0.04 },
    allowCashoutAfter: { type: Number, default: 1 },
    oneWinPerSec: { type: Number, default: 60 },
    forceFirstSafe: { type: Boolean, default: false },
    disableMineChange: { type: Boolean, default: false }
  }
 
}, { timestamps: true });
 
export default mongoose.model("Mines", minesSchema);
