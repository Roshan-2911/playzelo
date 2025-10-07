import express from "express";

import { protectedToken } from "../middlewares/protectedToken.js";
import { addBalance, debitBalance, myWallet } from "../controllers/wallet.controller.js";

const router = express.Router();

router.post("/deposit", protectedToken, addBalance);
router.post("/debit", protectedToken, debitBalance);
router.get("/me", protectedToken, myWallet);

export default router;
