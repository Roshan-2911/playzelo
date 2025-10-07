import mongoose from "mongoose";
import Wallet from "../models/Wallet.js";
import Transaction from "../models/Transaction.js";

export const getWallet = async (userId) => {
  let w = await Wallet.findOne({ userId });
  if (!w) w = await Wallet.create({ userId, balance: 0 });
  return w;
};

export const walletAdjust = async ({ userId, amount, type, meta = {}, extRef = null }) => {
  if (!["DEPOSIT", "WITHDRAW", "GAME_BET", "GAME_WIN", "COMMISSION", "ADJUST"].includes(type)) {
    throw new Error("Invalid transaction type");
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let wallet = await Wallet.findOneAndUpdate(
      { userId },
      {},
      { new: true, upsert: true, session }
    );

    const balanceBefore = wallet.balance || 0;
    const newBalance = balanceBefore + amount;

    if (newBalance < 0) throw new Error("Insufficient balance");

    wallet.balance = newBalance;
    await wallet.save({ session });

    await Transaction.create([{
      userId,
      type,
      amount: Math.abs(amount),
      balanceBefore, 
      balanceAfter: newBalance,
      meta,
      extRef,
    }], { session });

    await session.commitTransaction();
    session.endSession();

    return { balance: newBalance };
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
};
