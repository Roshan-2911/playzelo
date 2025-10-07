import Transaction from "../models/Transaction.js";
import { walletAdjust } from "../services/wallet.service.js";

// 📌 Create a Transaction (Admin only or System use)
export const createTransaction = async (req, res) => {
  try {
    const { userId, amount, type, meta, gameId } = req.body;

    if (!userId || !amount || !type) {
      return res.status(400).json({ success: false, message: "userId, amount & type are required" });
    }

    if (amount <= 0) {
      return res.status(400).json({ success: false, message: "Amount must be greater than 0" });
    }

    // ✅ Use walletAdjust to update balance + log transaction
    const result = await walletAdjust({
      userId,
      amount: type === "WITHDRAW" || type === "GAME_BET" ? -amount : amount,
      type,
      meta,
      extRef: gameId || null,
    });

    res.status(201).json({
      success: true,
      message: "Transaction created successfully",
      balance: result.balance,
    });
  } catch (err) {
    console.error("❌ Transaction create error:", err.message);
    res.status(500).json({ success: false, message: "Server error while creating transaction" });
  }
};

export const myTransactions = async (req, res) => {
  const userId = req.user.id;
  try {
    const txns = await Transaction.find({ userId })
      .populate("userId", "username email profileImage")
      .sort({ createdAt: -1 })
      .lean();

    if (!txns || txns.length === 0) {
      return res.status(404).json({ success: false, message: "No transactions found" });
    }

    const totalRevenue = txns.reduce((sum, txn) => sum + (txn.amount || 0), 0);

    res.json({ 
      success: true, 
      totalRevenue,   // ✅ personal revenue
      transactions: txns 
    });
  } catch (err) {
    console.error("❌ Transaction fetch error:", err.message);
    res.status(500).json({ success: false, message: "Server error while fetching transactions" });
  }
};

// 📌 Get Transaction by ID
export const getTransactionById = async (req, res) => {
  try {
    const userId = req.user.id;
    const txnId = req.params.id;

    // ✅ Ensure transaction belongs to the logged-in user
    const txn = await Transaction.findOne({ _id: txnId, userId })
      .populate("userId", "username email profileImage")
      .lean();

    if (!txn) {
      return res.status(404).json({ success: false, message: "Transaction not found" });
    }

    res.json({ success: true, transaction: txn });
  } catch (err) {
    console.error("❌ Transaction fetch error:", err.message);
    res.status(500).json({ success: false, message: "Server error while fetching transaction" });
  }
};