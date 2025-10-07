import mongoose from 'mongoose';
import Wallet from '../models/Wallet.js';
import Transaction from '../models/Transaction.js';

export const getWallet = async (userId) => {
  let w = await Wallet.findOne({ user: userId });
  if (!w) w = await Wallet.create({ user: userId });
  return w;
};

// Atomic credit/debit with ledger entry
export const walletAdjust = async ({ userId, amount, type, meta={}, extRef=null }) => {
  if (!['DEPOSIT','WITHDRAW','GAME_DEBIT','GAME_CREDIT','ADJUST'].includes(type))
    throw new Error('Invalid txn type');

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const w = await Wallet.findOneAndUpdate({ user: userId }, {}, { new: true, upsert: true, session });
    const newBal = (w.balance || 0) + amount; // negative amount allowed for debits
    if (newBal < 0) throw new Error('Insufficient balance');

    w.balance = newBal;
    await w.save({ session });

    await Transaction.create([{
      user: userId,
      type,
      amount: Math.abs(amount),
      balanceAfter: newBal,
      meta,
      extRef
    }], { session });

    await session.commitTransaction();
    session.endSession();
    return { balance: newBal };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};
