import mongoose from "mongoose";
import Wallet from "../../common/models/Wallet.js";
import Transaction from "../../common/models/Transaction.js";
import { rollDice, determineOutcome } from "../utils/dice.js";

// 🟢 Get current wallet state
export const getState = async (req, res) => {
  try {
    const wallet = await Wallet.findOne({ userId: req.user.id });
    if (!wallet) return res.json({ balance: 0 });

    res.json({
      balance: wallet.balance,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 🟢 Place Bet
export const placeBet = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const userId = req.user.id;
    const { amount } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: "Invalid bet amount" });
    }

    let wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new Error("Wallet not found");

    if (wallet.balance < amount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    const balanceBefore = wallet.balance;
    wallet.balance -= amount;
    const balanceAfter = wallet.balance;
    await wallet.save({ session });

    // Create BET transaction
    const txn = await Transaction.create(
      [
        {
          userId,
          type: "GAME_BET",
          amount,
          balanceBefore,
          balanceAfter,
          meta: { reference: `DICE_BET_${Date.now()}` },
        },
      ],
      { session }
    );

    await session.commitTransaction();

    res.json({
      success: true,
      message: "Bet placed successfully!",
      transactionId: txn[0]._id,
      walletBalance: balanceAfter,
      betAmount: amount,
    });
  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ error: err.message });
  } finally {
    session.endSession();
  }
};

// 🟢 Roll the dice
export const rollStakedDice = async (req, res) => {
  try {
    const userId = req.user.id;
    const { betAmount } = req.body;

    if (!betAmount || betAmount <= 0) {
      return res.status(400).json({ error: "No active bet found" });
    }

    const dice = rollDice();
    const outcome = determineOutcome(dice, betAmount);

    if (outcome.type !== "multiplier") {
      return res.json({
        outcome: outcome.type,
        emoji: outcome.type === "snake" ? "🛸" : "🔥",
        dice,
        winnings: 0,
        message: `Game Over! Hit ${outcome.type.toUpperCase()}`,
      });
    }

    res.json({
      outcome: "multiplier",
      emoji: "🎲",
      dice,
      multiplier: outcome.multiplier,
      winnings: outcome.winnings,
      message: `You got ${outcome.multiplier}x multiplier!`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 🟢 Cashout winnings
export const cashout = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const userId = req.user.id;
    const { winnings } = req.body;

    if (!winnings || winnings <= 0) {
      return res.status(400).json({ error: "No winnings to cashout" });
    }

    let wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new Error("Wallet not found");

    const balanceBefore = wallet.balance;
    wallet.balance += winnings;
    const balanceAfter = wallet.balance;
    await wallet.save({ session });

    await Transaction.create(
      [
        {
          userId,
          type: "GAME_WIN",
          amount: winnings,
          balanceBefore,
          balanceAfter,
          meta: { reference: `DICE_CASHOUT_${Date.now()}` },
        },
      ],
      { session }
    );

    await session.commitTransaction();

    res.json({
      success: true,
      message: "Cashed out successfully!",
      payout: winnings,
      walletBalance: balanceAfter,
    });
  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ error: err.message });
  } finally {
    session.endSession();
  }
};
