import mongoose from 'mongoose';

const cardSchema = new mongoose.Schema({ r:String, s:String, id:String },{_id:false});

const teenpattiSchema = new mongoose.Schema({
  table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', index: true },
  deck:  [cardSchema],
  hands: [{
    seat: Number,
    cards: [cardSchema]
  }],
  activeSeats: [Number],
  round: { type: Number, default: 1 },
  isShow: { type: Boolean, default: false },
  winnerSeat: { type: Number, default: null }
}, { timestamps: true });

export default mongoose.model('Teenpatti', teenpattiSchema);
