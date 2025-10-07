import mongoose from "mongoose";
import Transaction from "../../common/models/Transaction.js";
import Spin from "../models/Spin.js";
import Symbol from "../models/Symbol.js";
import Wallet from "../../common/models/Wallet.js";

const weightedRandom = (items) => {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  const random = Math.random() * totalWeight;
  let current = 0;

  for (let item of items) {
    current += item.weight;
    if (random <= current) return item;
  }
};

export const spinJackpot = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const userId = req.user?.id;   
    const { betAmount } = req.body;

    let wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) {
      // Auto-create wallet if missing
      wallet = await Wallet.create([{ userId, balance: 0 }], { session });
      wallet = wallet[0];
    }

    if (wallet.balance < betAmount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    const balanceBefore = wallet.balance;

    // 🔹 Deduct bet
    wallet.balance -= betAmount;

    // 🔹 Pick 3 random symbols
    const symbols = await Symbol.find().session(session);
    const picks = [weightedRandom(symbols), weightedRandom(symbols), weightedRandom(symbols)];
    const symbolNames = picks.map(p => p.name);

    const isWin = symbolNames.every(s => s === symbolNames[0]);
    let payout = 0;

    if (isWin) {
      const winningSymbol = picks[0];
      payout = betAmount * winningSymbol.multiplier;
      wallet.balance += payout; // ✅ credit winnings
    }

    const balanceAfter = wallet.balance;
    await wallet.save({ session });

    // 🔹 Create Spin record
    const spin = await Spin.create([{
      userId,
      betAmount,
      result: symbolNames,
      win: isWin,
      payout
    }], { session });

    // 🔹 Record bet transaction
    await Transaction.create([{
      userId,
      type: "GAME_BET",
      amount: betAmount,
      balanceBefore,
      balanceAfter,
      game: spin[0]._id,
      meta: { reference: `JACKPOT_BET_${spin[0]._id}` }
    }], { session });

    // 🔹 If win → record win transaction
    if (isWin && payout > 0) {
      await Transaction.create([{
        userId,
        type: "GAME_WIN",
        amount: payout,
        balanceBefore,
        balanceAfter,
        game: spin[0]._id,
        meta: { reference: `JACKPOT_WIN_${spin[0]._id}` }
      }], { session });
    }

    await session.commitTransaction();

    res.json({
      success: true,
      symbols: picks.map(p => ({ name: p.name, image: `/uploads/symbols/${p.image}` })),
      isWin,
      payout,
      walletBalance: balanceAfter
    });

  } catch (err) {
    await session.abortTransaction();
    console.error(err);
    res.status(500).json({ error: err.message || "Something went wrong" });
  } finally {
    session.endSession();
  }
};


export const createSymbol = async (req, res) => {
  try {
    const { name, multiplier, weight } = req.body;

    if (!name || !multiplier || !weight) {
      return res.status(400).json({ success: false, message: "All fields required" });
    }
    const symbolImage = req.file ? req.file.filename : "not available";
    const symbol = await Symbol.create({ name, symbol: symbolImage, multiplier, weight });

    res.status(201).json({ success: true, symbol });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Get all symbols
export const getSymbols = async (req, res) => {
  try {
    const symbols = await Symbol.find();

    res.status(200).json({
      success: true,
      count: symbols.length,
      symbols: symbols.map(s => ({
        id: s._id,
        name: s.name,
        image: `/uploads/symbols/${s.symbol}`, // agar tumne uploads folder rakha hai
        multiplier: s.multiplier,
        weight: s.weight
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
