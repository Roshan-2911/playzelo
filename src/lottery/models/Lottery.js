import mongoose from "mongoose";

const pricePrizeMap = {
  25: 200000,   // 2 lakh
  50: 500000,   // 5 lakh
  75: 700000,   // 7 lakh
  100: 1000000, // 10 lakh
};
const lotteryTicketSchema = new mongoose.Schema({
  lotteryId: { type: mongoose.Schema.Types.ObjectId, ref: "Lottery", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  ticketNumber: { type: String, required: true },
  isBooked: { type: Boolean, default: false },
  isWinner: { type: Boolean, default: false },
   position: { type: String, default: null }, 
}, { timestamps: true });
 
const lotterySchema = new mongoose.Schema({
  title: { type: String, required: true },
  ticketPrice: { 
    type: Number, 
    required: true, 
    enum: Object.keys(pricePrizeMap).map(Number)
  },
  prizeAmount: { 
    type: Number, 
    required: true,
    enum: Object.values(pricePrizeMap),
    validate: {
      validator: function(v) {
        return pricePrizeMap[this.ticketPrice] === v;
      },
      message: props => 
        `❌ Invalid prizeAmount ${props.value} for ticketPrice ${props.instance.ticketPrice}`
    }
  },

  startTime: { type: Date, required: true },
  endTime: { type: Date, required: true },
  drawTime: { type: Date, required: true },

  ticketPrefix: { type: Number, required: true }, 
  ticketStart: { type: Number, required: true },  
  ticketEnd: { type: Number, required: true },  

  status: {
    type: String,
    enum: ["AVAILABLE","SOLVED" ,"CLOSED"],
    default: "AVAILABLE"
  },
  lotteryTicket:{
    type: mongoose.Schema.Types.ObjectId,
    ref: "LotteryTicket"
  }
},{ timestamps: true });

// 👇 Auto-set correct prizeAmount before saving
lotterySchema.pre("validate", function(next) {
  if (this.ticketPrice && pricePrizeMap[this.ticketPrice]) {
    this.prizeAmount = pricePrizeMap[this.ticketPrice];
  }
  next();
});
lotteryTicketSchema.pre("save", function(next) {
  if (this.userId && !this.isBooked) {
    this.isBooked = true;
  }
  next();
});
export default mongoose.model("Lottery", lotterySchema);
