import mongoose from "mongoose";
import Table from "../models/Table.js";
import Wallet from "../../common/models/Wallet.js";
import Transaction from "../../common/models/Transaction.js";
import { AppError, asyncWrap } from "../../common/utils/errors.js";

export const createTable = asyncWrap(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const userId = req.user.id;
    const { bootAmount = 10, maxPlayers = 6 } = req.body;

    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new Error("Wallet not found");

    if (wallet.balance < bootAmount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    const balanceBefore = wallet.balance;
    wallet.balance -= bootAmount;
    const balanceAfter = wallet.balance;
    await wallet.save({ session });

    const table = await Table.create([{
      bootAmount,
      maxPlayers,
      players: [{ userId, seat: 0, isPacked: false, isSeen: false, lastBet: 0 }]
    }], { session });

    await Transaction.create([{
      userId,
      type: "GAME_BET",
      amount: bootAmount,
      balanceBefore,
      balanceAfter,
      game: table[0]._id,
      meta: { reference: `TABLE_CREATE_${table[0]._id}` }
    }], { session });

    await session.commitTransaction();

    res.json({
      success: true,
      message: "Table created successfully",
      table: table[0],
      walletBalance: balanceAfter
    });

  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ error: err.message });
  } finally {
    session.endSession();
  }
});

export const joinTable = asyncWrap(async (req, res) => {
  const tableId = req.params.id;
  const table = await Table.findById(tableId);
  if (!table) throw new AppError('Table not found', 404);

  if (table.players.some(p => p.userId.toString() === req.user._id.toString()))
    throw new AppError('Already joined');

  if (table.players.length >= table.maxPlayers) throw new AppError('Table full');

  const seat = table.players.length;
  table.players.push({ userId: req.user._id, seat, isPacked: false, isSeen: false, lastBet: 0 });
  await table.save();

  res.json(table);
});

export const leaveTable = asyncWrap(async (req, res) => {
  const table = await Table.findById(req.params.tableId);
  if (!table) throw new AppError('Table not found', 404);

  table.players = table.players.filter(p => p.userId.toString() !== req.user._id.toString());
  await table.save();

  res.json({ ok: true });
});

export const tableList = asyncWrap(async (req, res) => {
  const table = await Table.find().populate('players.userId', 'username balance');
  res.json(table);
});