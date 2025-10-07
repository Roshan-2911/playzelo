import express from "express";

import { addManualWinner, buyTicket, createLottery, drawLottery, getCurrentLotteryTicketStats,  getDashboardStats, getLotteries, getManualWinners, getTickets, searchTicketByNumber } from "../controller/lottery.controller.js";
import { protectedToken } from "../../common/middlewares/protectedToken.js";
import { authProtect } from "../../common/middlewares/authProtect.js";

const router = express.Router();

// ---------------- Admin Routes ----------------
router.post("/create", createLottery);
router.post("/draw/:lotteryId", drawLottery);

// ---------------- User Routes ----------------
router.get("/", getLotteries);
router.get("/tickets/search", searchTicketByNumber);
router.get("/tickets/:lotteryId", getTickets);
router.post("/:lotteryId/buy", protectedToken, buyTicket);

// ---------------- Manual Winner ----------------
router.post("/announce-winner/:lotteryId",authProtect, addManualWinner);
router.get("/winners/:lotteryId", getManualWinners);

// ---------------- Dashboard ----------------
router.get("/dashboard/stats", getDashboardStats);

// ---------------- Ticket Stats ----------------
router.get("/status/:lotteryId", getCurrentLotteryTicketStats);

export default router;
