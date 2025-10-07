import mongoose from "mongoose";

const lotteryTicketSchema = new mongoose.Schema({
  lotteryId: { type: mongoose.Schema.Types.ObjectId, ref: "Lottery", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  ticketNumber: { type: String, required: true },
  isBooked: { type: Boolean, default: false },
  isWinner: { type: Boolean, default: false },
   position: { type: String, default: null }, 
}, { timestamps: true });
 
export default mongoose.model("LotteryTicket", lotteryTicketSchema);