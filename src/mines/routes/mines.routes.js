import express from "express";
import { adminOverride, cashout, getStats, pickCell, startGame } from "../controllers/mines.controller.js";
import { protectedToken } from "../../common/middlewares/protectedToken.js";
import { authProtect, isAdmin } from "../../common/middlewares/authProtect.js";

const router = express.Router();

// User routes (no auth for now)
router.post("/start",protectedToken, startGame);
router.post("/pick/:gameId",protectedToken, pickCell);
router.post("/cashout/:gameId",protectedToken, cashout);

// Admin route
router.post("/admin-override",authProtect , adminOverride);

// Stats route
router.get("/stats", getStats);

export default router;
