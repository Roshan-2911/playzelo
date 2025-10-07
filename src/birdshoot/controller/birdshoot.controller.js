import mongoose from "mongoose";
import Transaction from "../../common/models/Transaction.js";
import Wallet from "../../common/models/Wallet.js";
import BirdSession from "../models/BirdSession.js";
import GameRecord from "../models/BirdRecord.js";
import Bird from "../models/Bird.js";

// ✅ helper: calculate shots
const calculateShots = (betAmount) => {
  const shotsPer10Rs = 3;
  return Math.floor(betAmount / 10) * shotsPer10Rs;
};

// 🎯 Start Session
export const startBet = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const userId = req.user?.id;
    const { betAmount } = req.body;
    const amount = Number(betAmount);

    if (amount < 10 || amount % 10 !== 0) {
      return res.status(400).json({ error: "Bet must be multiple of 10 (min ₹10)" });
    }

    const totalShots = calculateShots(amount);
    if (totalShots <= 0) {
      return res.status(400).json({ error: "Invalid bet amount" });
    }

    // 🔹 Fetch wallet
    const wallet = await Wallet.findOne({ userId}).session(session);
    if (!wallet) throw new Error("Wallet not found");

    if (wallet.balance < amount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    const balanceBefore = wallet.balance;
    wallet.balance -= amount;
    await wallet.save({ session });

    // 🔹 Create game session
    const birdSession = await BirdSession.create([{
      userId,
      betAmount: amount,
      initialShots: totalShots,
      shotsLeft: totalShots,
      isActive: true
    }], { session });

    // 🔹 Log transaction
    await Transaction.create([{
      userId,
      type: "GAME_BET",
      amount,
      balanceBefore,
      balanceAfter: wallet.balance,
      game: birdSession[0]._id,
      meta: { reference: `BIRD_BET_${birdSession[0]._id}` }
    }], { session });

    await session.commitTransaction();
    res.json({
      message: "Session started",
      balance: wallet.balance,
      sessionId: birdSession[0]._id,
      shots: totalShots
    });
  } catch (err) {
    await session.abortTransaction();
    console.error("❌ startSession error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  } finally {
    session.endSession();
  }
};

// 🎯 Shoot Bird
// export const shootBird = async (req, res) => {
//   try {
//     const userId = req.user?.id;
//     const { sessionId, birdId } = req.body;

//     // 1. Validate bird
//     const bird = await Bird.findById(birdId);
//     if (!bird) return res.status(400).json({ error: "Invalid bird" });

//     // 2. Validate active session
//     const birdSession = await BirdSession.findOne({
//       _id: sessionId,   // ✅ FIXED
//       userId,
//       isActive: true
//     });

//     if (!birdSession || birdSession.shotsLeft <= 0) {
//       return res.status(400).json({ error: "Session not found or ended" });
//     }

//     // 3. Probability check
//     const isHit = Math.random() < bird.probability;

//     birdSession.shotsLeft -= 1;
//     if (birdSession.shotsLeft === 0) birdSession.isActive = false;

//     let wonAmount = 0;
//     if (isHit) {
//       wonAmount = birdSession.betAmount * bird.multiplier;

//       // ✅ Better approach: use Wallet model instead of User.walletBalance
//       await Wallet.findOneAndUpdate(
//         { userId },
//         { $inc: { balance: wonAmount } }
//       );
//     }

//     await birdSession.save();

//     // 4. Record result if session ends
//     if (!birdSession.isActive) {
//       await GameRecord.create({
//         userId,
//         birdType: bird.name,
//         betAmount: birdSession.betAmount,
//         multiplier: bird.multiplier,
//         shotsUsed: birdSession.initialShots,
//         wonAmount
//       });
//     }

//     res.json({
//       isHit,
//       shotsLeft: birdSession.shotsLeft,
//       wonAmount: isHit ? wonAmount : 0,
//       gameOver: birdSession.shotsLeft === 0,
//       birdImageUrl: bird.imagePath,
//       birdName: bird.name
//     });
//   } catch (err) {
//     console.error("❌ shootBird error:", err);
//     res.status(500).json({ error: "Internal Server Error" });
//   }
// };

export const shootBird = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { sessionId, birdId } = req.body;

    // 1. Validate bird
    const bird = await Bird.findById(birdId);
    if (!bird) return res.status(400).json({ error: "Invalid bird" });

    // 2. Validate active session
    const birdSession = await BirdSession.findOne({
      _id: sessionId,
      userId,
      isActive: true
    });

    if (!birdSession || birdSession.shotsLeft <= 0) {
      return res.status(400).json({ error: "Session not found or ended" });
    }

    // 3. Probability check
    const isHit = Math.random() < bird.probability;

    birdSession.shotsLeft -= 1;
    if (birdSession.shotsLeft === 0) birdSession.isActive = false;

    let wonAmount = 0;
    if (isHit) {
      wonAmount = birdSession.betAmount * bird.multiplier;

      // 🔹 Add to totalWon (new field in BirdSession schema)
      birdSession.totalWon = (birdSession.totalWon || 0) + wonAmount;
    }

    await birdSession.save();

    // 4. Record result if session ends
    if (!birdSession.isActive) {
      // Add total won only once when game ends
      if (birdSession.totalWon > 0) {
        await Wallet.findOneAndUpdate(
          { userId },
          { $inc: { balance: birdSession.totalWon } }
        );
      }

      // Create game record
      await GameRecord.create({
        userId,
        birdType: bird.name,
        betAmount: birdSession.betAmount,
        multiplier: bird.multiplier,
        shotsUsed: birdSession.initialShots,
        wonAmount: birdSession.totalWon || 0
      });
    }

    res.json({
      isHit,
      shotsLeft: birdSession.shotsLeft,
      wonAmount: isHit ? wonAmount : 0,     
      totalWon: birdSession.totalWon || 0,
      gameOver: birdSession.shotsLeft === 0,
      birdImageUrl: bird.imagePath,
      birdName: bird.name
    });
  } catch (err) {
    console.error("❌ shootBird error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
};
