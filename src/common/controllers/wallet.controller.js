import { getWallet, walletAdjust } from "../services/wallet.service.js";

export const addBalance = async (req, res) => {
  try {
    const userId = req.user.id;
    const { amount } = req.body;
    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, message: "Invalid amount" });
    }

    const result = await walletAdjust({ userId, amount, type: "DEPOSIT" });
    res.json({ success: true, message: "Balance added", balance: result.balance });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const debitBalance = async (req, res) => {
  try {
    const userId = req.user.id;
    const { amount } = req.body;
    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, message: "Invalid amount" });
    }

    const result = await walletAdjust({ userId, amount: -amount, type: "WITHDRAW" });
    res.json({ success: true, message: "Balance debited", balance: result.balance });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const myWallet = async (req, res) => {
  const userId = req.user.id;
  try {
    const wallet = await getWallet(userId);
    await wallet.populate("userId", "username mobile email profileImage");
    res.json({ 
      success: true,
      message: "Wallet balance fetched", 
      data: wallet 
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};





