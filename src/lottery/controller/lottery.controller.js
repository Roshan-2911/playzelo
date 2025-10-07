import mongoose from "mongoose";
import Lottery from "../models/Lottery.js";
import LotteryTicket from "../models/LotteryTicket.js";
import Wallet from "../../common/models/Wallet.js";
import Transaction from "../../common/models/Transaction.js";

// ✅ Create Lottery (Admin)
export const createLottery = async (req, res) => {
  try {
    const {
      title,
      ticketPrice,
      prizeAmount,
      startTime,
      endTime,
      drawTime,
      ticketPrefix,
      ticketStart,
      ticketEnd,
      isBunch,
      bunchSize,
    } = req.body;

    // 🔹 Create new lottery
    const lottery = new Lottery({
      title,
      ticketPrice,
      prizeAmount,
      startTime,
      endTime,
      drawTime,
      ticketPrefix,
      ticketStart,
      ticketEnd,
    });

    await lottery.save();

    let tickets = [];
    let currentPrefix = ticketPrefix;
    let lastNumber = ticketStart; 

    if (isBunch && bunchSize) {
    
      const fixedNumber = lastNumber + 1;
      for (let i = 0; i < bunchSize; i++) {
        tickets.push({
          lotteryId: lottery._id,
          ticketNumber: `${currentPrefix}/${fixedNumber}`,
        });
        currentPrefix++;
      }
    } else {
     
      for (let i = lastNumber + 1; i <= ticketEnd; i++) {
        tickets.push({
          lotteryId: lottery._id,
          ticketNumber: `${ticketPrefix}/${i}`,
        });
      }
    }

    await LotteryTicket.insertMany(tickets);

    
    res.status(201).json({
      message: "Lottery created successfully",
      data:{
        lottery,
        totalTickets: tickets.length,
        tickets
    }, 
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ✅ Get active lotteries
export const getLotteries = async (req, res) => {
  try {
    const lotteries = await Lottery.find({ status: "OPEN" }).sort({ drawTime: 1 });
    res.json({ lotteries });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ✅ Get tickets of a lottery
export const getTickets = async (req, res) => {
  try {
    const { lotteryId } = req.params;
    const tickets = await LotteryTicket.find({ lotteryId }).sort({ ticketNumber: 1 });
    res.status(200).json({message: "Tickets fetched",status:"success", data: tickets });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ✅ Buy ticket(s) by ticket numbers
export const buyTicket = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const userId = req.user?.id;  // ✅ make sure you're setting req.user.id in middleware
    const { lotteryId } = req.params;
    const { ticketNumbers } = req.body;

    if (!Array.isArray(ticketNumbers) || ticketNumbers.length === 0) {
      return res.status(400).json({ message: "ticketNumbers array required" });
    }

    // 🔹 Fetch lottery
    const lottery = await Lottery.findById(lotteryId).session(session);
    if (!lottery || lottery.status !== "OPEN") {
      return res.status(400).json({ message: "Lottery not available" });
    }

    // 🔹 Find requested tickets that are available
    const ticketsToBuy = await LotteryTicket.find({
      lotteryId,
      status: "SOLDED",
      ticketNumber: { $in: ticketNumbers },
      isBooked: false
    }).session(session);

    if (ticketsToBuy.length !== ticketNumbers.length) {
      return res.status(400).json({ message: "Some tickets are already booked" });
    }

    const totalPrice = ticketsToBuy.length * lottery.ticketPrice;

    // 🔹 Fetch wallet
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new Error("Wallet not found");

    if (wallet.balance < totalPrice) {
      return res.status(400).json({ message: "Insufficient balance" });
    }

    // 🔹 Deduct money
    const balanceBefore = wallet.balance;
    wallet.balance -= totalPrice;
    const balanceAfter = wallet.balance;

    await wallet.save({ session });

    // 🔹 Update tickets in bulk
    await LotteryTicket.updateMany(
  { _id: { $in: ticketsToBuy.map(t => t._id) } },
  { $set: { userId } },   // ⚡ bas userId set karna hai
  { session }
);


    // 🔹 Record Transaction
    await Transaction.create([{
      userId,
      type: "GAME_BET",  
      amount: totalPrice,
      balanceBefore,
      balanceAfter,
      game: lottery._id, 
      meta: { tickets: ticketNumbers }
    }], { session });

    await session.commitTransaction();

    // 🔹 Final Response
    res.json({
      success: true,
      message: "Tickets purchased",
      tickets: ticketsToBuy,
      totalPrice,
      walletBalance: balanceAfter
    });

  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

// ✅ Draw lottery & select winner (Admin)
export const drawLottery = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { lotteryId } = req.params;
    const lottery = await Lottery.findById(lotteryId).session(session);
    if (!lottery) return res.status(404).json({ message: "Lottery not found" });
    if (lottery.status !== "OPEN") return res.status(400).json({ message: "Lottery not open" });

    // 🔹 Get booked tickets
    const tickets = await LotteryTicket.find({ lotteryId, isBooked: true }).session(session);
    if (tickets.length === 0) return res.status(400).json({ message: "No tickets booked" });

    // 🔹 Pick winner randomly
    const winnerIndex = Math.floor(Math.random() * tickets.length);
    const winnerTicket = tickets[winnerIndex];
    winnerTicket.isWinner = true;
    await winnerTicket.save({ session });

    // 🔹 Update lottery status
    lottery.status = "DRAWN";
    await lottery.save({ session });

    // 🔹 Credit winning to user wallet
    const wallet = await Wallet.findOne({ user: winnerTicket.userId }).session(session);
    if (!wallet) throw new Error("Winner wallet not found");
    wallet.winningBalance += lottery.prizeAmount;
    await wallet.save({ session });

    // 🔹 Transaction entry (compatible with your enum)
    await Transaction.create([{
      user: winnerTicket.userId,
      wallet: wallet._id,
      bucket: "WINNING",
      type: "LOTTERY_WIN_CREDIT",  
      amount: lottery.prizeAmount,
      reference: `LOTTERY_${lottery._id}`,
      status: "SUCCESS",
    }], { session });

    await session.commitTransaction();

    res.json({
      message: "Lottery drawn",
      winnerTicket,
      lotteryId: lottery._id,
      prizeAmount: lottery.prizeAmount
    });

  } catch (err) {
    await session.abortTransaction();
    res.status(500).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

export const addManualWinner = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { lotteryId } = req.params;
    const { ticketNumber, prizeAmount, position } = req.body;

    if (!prizeAmount || isNaN(Number(prizeAmount)) || Number(prizeAmount) <= 0) {
      return res.status(400).json({ message: "Valid prizeAmount is required" });
    }
    const prize = Number(prizeAmount);

    // 1. Lottery check
    const lottery = await Lottery.findById(lotteryId).session(session);
    if (!lottery) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Lottery not found" });
    }

    // 2. Ticket & user
    const ticket = await LotteryTicket.findOne({ lotteryId, ticketNumber })
      .populate("userId", "_id username email")
      .session(session);

    if (!ticket) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Ticket not found" });
    }
    if (!ticket.userId) {
      await session.abortTransaction();
      return res.status(400).json({ message: "This ticket is not booked by any user" });
    }

    // winnerUserId (handle populated doc or plain ObjectId)
    const winnerUserId = ticket.userId._id ? ticket.userId._id : ticket.userId;

    // 3. Wallet fetch (by correct field name: userId)
    let wallet = await Wallet.findOne({ userId: winnerUserId }).session(session);

    // Option: create wallet automatically if you want (safer to require wallet exists)
    if (!wallet) {
      // OPTIONAL: create wallet for user if you prefer auto-create
      // wallet = await Wallet.create([{ userId: winnerUserId, balance: 0 }], { session });
      // wallet = wallet[0];

      await session.abortTransaction();
      return res.status(404).json({ message: "Wallet not found for winner" });
    }

    // 4. Update wallet depending on schema
    // Support two common wallet styles:
    //  - single `balance` (number)
    //  - split balances: playBalance, winningBalance
    let balanceBefore, balanceAfter;
    if (typeof wallet.balance !== "undefined") {
      balanceBefore = wallet.balance || 0;
      wallet.balance = balanceBefore + prize;
      balanceAfter = wallet.balance;
    } else {
      // if you are using playBalance/winningBalance pattern
      balanceBefore = (wallet.winningBalance || 0);
      wallet.winningBalance = (wallet.winningBalance || 0) + prize;
      balanceAfter = wallet.winningBalance;
    }

    await wallet.save({ session });

    // 5. Mark ticket as winner
    ticket.isWinner = true;
    ticket.position = position ?? ticket.position ?? null;
    await ticket.save({ session });

    // 6. Transaction log (conforms to your Transaction schema)
    await Transaction.create([{
      userId: winnerUserId,
      type: "GAME_WIN",
      amount: prize,
      balanceBefore,
      balanceAfter,
      game: lottery._id,
      meta: {
        reference: `LOTTERY_MANUAL_${lottery._id}_${ticket.ticketNumber}`,
        ticket: ticket._id
      }
    }], { session });

    await session.commitTransaction();

    return res.json({
      message: "Manual winner declared",
      lotteryId: lottery._id,
      prizeAmount: prize,
      position: ticket.position,
      winnerTicket: {
        _id: ticket._id,
        ticketNumber: ticket.ticketNumber,
        userName: ticket.userId.username,
        userEmail: ticket.userId.email,
        isWinner: ticket.isWinner
      },
      walletBalance: balanceAfter
    });

  } catch (err) {
    await session.abortTransaction();
    console.error("addManualWinner error:", err);
    return res.status(500).json({ message: err.message || "Server error" });
  } finally {
    session.endSession();
  }
};

// ✅ Get Manual Winners (Admin + UI)
export const getManualWinners = async (req, res) => {
  try {
    const { lotteryId } = req.params;

    // 🟢 Find all tickets marked as winners in this lottery
    const winners = await LotteryTicket.find({ lotteryId, isWinner: true })
      .populate("userId", "username email")  // user ka naam + email
      .sort({ position: 1 }); // 1st, 2nd, 3rd order

    if (!winners || winners.length === 0) {
      return res.status(404).json({ message: "No winners found for this lottery" });
    }

    // Response
    res.json({
      message: "Winners fetched successfully",
      totalWinners: winners.length,
      winners: winners.map(w => ({
        _id: w._id,
        ticketNumber: w.ticketNumber,
        userName: w.userId?.username || null,
        userEmail: w.userId?.email || null,
        position: w.position || null,
        isWinner: w.isWinner
      }))
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ✅ Dashboard Stats API
export const getDashboardStats = async (req, res) => {
  try {
    const now = new Date();

    // Active lotteries
    const activeCount = await Lottery.countDocuments({ status: "OPEN" });

    // Completed lotteries
    const completedCount = await Lottery.countDocuments({ status: { $in: ["DRAWN", "CLOSED"] } });

    // Upcoming lotteries (startTime in future)
    const upcomingCount = await Lottery.countDocuments({ startTime: { $gt: now } });

    // Total Revenue = ticketPrice * booked tickets
    const revenueAgg = await LotteryTicket.aggregate([
      { $match: { isBooked: true } },
      {
        $lookup: {
          from: "lotteries",
          localField: "lotteryId",
          foreignField: "_id",
          as: "lottery"
        }
      },
      { $unwind: "$lottery" },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$lottery.ticketPrice" }
        }
      }
    ]);

    const totalRevenue = revenueAgg.length > 0 ? revenueAgg[0].totalRevenue : 0;

    res.json({
      activeCount,
      completedCount,
      upcomingCount,
      totalRevenue
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


// ✅ Lottery Ticket Stats API (Current Lottery)
export const getCurrentLotteryTicketStats = async (req, res) => {
  try {
    // 1️⃣ Find the latest/active lottery
    const {lotterId}=req.params
    const lottery = await Lottery.findOne({ lotterId, status: "OPEN" })
        .sort({ createdAt: -1 }); // latest first

    if (!lottery) {
      return res.status(404).json({ message: "No active lottery found" });
    }

    const lotteryId = lottery._id;

    // 2️⃣ Total tickets
    const totalTickets = await LotteryTicket.countDocuments({ lotteryId });

    // 3️⃣ Sold tickets
    const soldTickets = await LotteryTicket.countDocuments({ lotteryId, isBooked: true });

    // 4️⃣ Available tickets
    const availableTickets = totalTickets - soldTickets;

    // 5️⃣ Revenue
    const revenue = soldTickets * (lottery.ticketPrice || 0);

    res.json({
      lotteryId,
      totalTickets,
      soldTickets,
      availableTickets,
      revenue
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ✅ Search tickets by ticketNumber
export const searchTicketByNumber = async (req, res) => {
  try {
    const { ticketNumber } = req.query;

    if (!ticketNumber || ticketNumber.trim() === "") {
      return res.status(400).json({ message: "ticketNumber query is required" });
    }

    // 🔹 Case-insensitive partial match
    const tickets = await LotteryTicket.find({
      ticketNumber: { $regex: ticketNumber.trim(), $options: "i" }
    })
      .populate("userId", "username email") 
      .sort({ ticketNumber: 1 });

    res.json({
      message: "Tickets fetched",
      total: tickets.length,
      tickets: tickets.map(t => ({
        _id: t._id,
        ticketNumber: t.ticketNumber,
        status: t.isBooked ? "Sold" : "Available",
        buyer: t.userId ? t.userId.username : null,
        price: t.lotteryId?.ticketPrice || null, // optional, if populated
        soldDate: t.updatedAt, 
      })),
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};