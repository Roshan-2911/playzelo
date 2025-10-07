import Transaction from "../../common/models/Transaction.js";
import Wallet from "../../common/models/Wallet.js";
import Mines from "../models/Mines.js";
import mongoose from "mongoose";

function generateBoard(minesCount) {
  let board = Array(25).fill("safe");
  let mineIndexes = [];
  while (mineIndexes.length < minesCount) {
    let rand = Math.floor(Math.random() * 25);
    if (!mineIndexes.includes(rand)) {
      mineIndexes.push(rand);
      board[rand] = "mine";
    }
  }
  return board;
}

export const startGame = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const userId = req.user.id;
    const { betAmount, minesCount, mode } = req.body;

    if (!userId || !betAmount || !minesCount) {
      return res.status(400).json({ error: "Missing fields" });
    }

    // Find wallet
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new Error("Wallet not found");

    if (wallet.balance < betAmount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    // Deduct bet
    const balanceBefore = wallet.balance;
    wallet.balance -= betAmount;
    const balanceAfter = wallet.balance;
    await wallet.save({ session });

    // Generate board + create game
    const board = generateBoard(minesCount);
    const game = await Mines.create([{
      userId,
      betAmount,
      minesCount,
      board,
      profit: 0,
      revealed: [],
      mode: mode || "auto",
      status: "ongoing"
    }], { session });

    // Transaction entry
    await Transaction.create([{
      userId,
      type: "GAME_BET",
      amount: betAmount,
      balanceBefore,
      balanceAfter,
      game: game[0]._id,
      meta: { reference: `MINES_START_${game[0]._id}` }
    }], { session });

    await session.commitTransaction();

    res.json({
      success: true,
      gameId: game[0]._id,
      message: "Game started!",
      walletBalance: balanceAfter
    });
  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ error: err.message });
  } finally {
    session.endSession();
  }
};


//  Cashout (credit return to wallet)

export const cashout = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { gameId } = req.params;
    const game = await Mines.findById(gameId).session(session);
    if (!game || game.status !== "ongoing") {
      return res.status(400).json({ error: "Invalid game" });
    }

    // 🔹 Profit is only amount to return
    const profit = game.profit;

    // Update game
    game.status = "cashedout";
    game.cashoutAmount = profit; // cashout = profit
    await game.save({ session });

    // Credit profit to wallet
    const wallet = await Wallet.findOne({ userId: game.userId }).session(session);
    if (!wallet) throw new Error("Wallet not found");

    const balanceBefore = wallet.balance;
    wallet.balance += profit;
    const balanceAfter = wallet.balance;
    await wallet.save({ session });

    // Transaction entry
    await Transaction.create([{
      userId: game.userId,
      type: "GAME_WIN",
      amount: profit,
      balanceBefore,
      balanceAfter,
      game: game._id,
      meta: { reference: `MINES_CASHOUT_${game._id}` }
    }], { session });

    await session.commitTransaction();

    // Return only profit info
    res.json({
      success: true,
      message: `You cashed out ₹${profit}, new balance is ₹${wallet.balance}`,
      profit,
      revealed: game.revealed,
      walletBalance: wallet.balance
    });
  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ error: err.message });
  } finally {
    session.endSession();
  }
};



// 🎯 Pick Cell
export const pickCell = async (req, res) => {
  try {
    const { gameId } = req.params;
    const { cellIndex } = req.body;
    const game = await Mines.findById(gameId);

    if (!game || game.status !== "ongoing") {
      return res.status(400).json({ error: "Invalid or finished game" });
    }

    if (game.revealed.includes(cellIndex)) {
      return res.status(400).json({ error: "Cell already opened" });
    }

    // ✅ Utility: Dynamic profit calculation
    const calculateProfit = (safePicks, betAmount, minesCount) => {
      const totalCells = 25;
      const safeCells = totalCells - minesCount;
      const ratio = safeCells / totalCells;
      const multiplier = safePicks / ratio;
      return betAmount * multiplier;
    };

    // ✅ Admin Force Next Click
    if (game.mode === "admin" && game.nextClick) {
      if (game.nextClick === "boom") {
        game.status = "lost";
        await game.save();
        return res.json({ result: "mine", status: "lost" });
      }
      if (game.nextClick === "safe") {
        game.revealed.push(cellIndex);
        game.safePicks += 1;
        game.profit = calculateProfit(game.safePicks, game.betAmount, game.minesCount);
        await game.save();
        return res.json({
          result: "safe",
          profit: game.profit,
          revealed: game.revealed,
          safePicks: game.safePicks
        });
      }
    }

    // ✅ Forced Win/Lose
    if (game.mode === "admin" && game.forcedResult) {
      if (game.forcedResult === "lose") {
        game.status = "lost";
        await game.save();
        return res.json({ result: "mine", status: "lost" });
      } else {
        game.revealed.push(cellIndex);
        game.safePicks += 1;
        game.profit = calculateProfit(game.safePicks, game.betAmount, game.minesCount);
        await game.save();
        return res.json({
          result: "safe",
          profit: game.profit,
          revealed: game.revealed,
          safePicks: game.safePicks
        });
      }
    }

    // ✅ Normal auto mode
    if (game.board[cellIndex] === "mine") {
      game.status = "lost";
      await game.save();
      return res.json({ result: "mine", status: "lost" });
    } else {
      game.revealed.push(cellIndex);
      game.safePicks += 1;
      game.profit = calculateProfit(game.safePicks, game.betAmount, game.minesCount);
      await game.save();
      return res.json({
        result: "safe",
        profit: game.profit,
        revealed: game.revealed,
        safePicks: game.safePicks
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};



//  Admin Override
export const adminOverride = async (req, res) => {
  try {
    const { gameId } = req.params; // ID yahin se milegi
    const { forcedResult, nextClick, forceCashout, defaultMines, boardSeed, payoutConfig } = req.body;

    const game = await Mines.findById(gameId);
    if (!game) return res.status(404).json({ error: "Game not found" });

    game.mode = "admin";
    if (forcedResult) game.forcedResult = forcedResult;
    if (nextClick) game.nextClick = nextClick;
    if (forceCashout) game.forceCashout = forceCashout;
    if (defaultMines) game.defaultMines = defaultMines;
    if (boardSeed) game.boardSeed = boardSeed;
    if (payoutConfig) game.payoutConfig = { ...game.payoutConfig, ...payoutConfig };

    if (payoutConfig?.profitPercent !== undefined && game.profit !== undefined) {
      const percent = payoutConfig.profitPercent;
      game.profit = game.profit * (1 + percent / 100);
      game.profit = Math.round(game.profit * 10000) / 10000;
    }

    await game.save();
    res.json({ success: true, game });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};



//  Dashboard Metrics
export const getStats = async (req, res) => {
  try {
    // ✅ Total unique users
    const totalUsers = (await Mines.distinct("userId")).length;

    // ✅ Total bets (sum of betAmount)
  // ✅ Total bets (only initial betAmount when game started)
    const betsAgg = await Mines.aggregate([
      { $match: { status: { $in: ["ongoing", "cashedout", "lost"] } } }, // sirf valid games
      { $group: { _id: null, total: { $sum: "$betAmount" } } }
    ]);
    const totalBets = betsAgg[0]?.total || 0;

    // ✅ Total Cashouts (sum of cashoutAmount)
    const cashoutAgg = await Mines.aggregate([
      { $match: { status: "cashedout" } },
      { $group: { _id: null, total: { $sum: "$cashoutAmount" } } }
    ]);
    const totalCashouts = cashoutAgg[0]?.total || 0;

    // ✅ Active players
    const activePlayers = (await Mines.distinct("userId", { status: "ongoing" })).length;

    res.json({
      totalUsers,
      totalBets,
      totalCashouts,
      activePlayers
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};