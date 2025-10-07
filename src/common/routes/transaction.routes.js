import express from "express";
import { protectedToken } from "../middlewares/protectedToken.js";
import { myTransactions, getTransactionById, createTransaction } from "../controllers/transaction.controller.js";

const router = express.Router();

// 🔒 User endpoints
router.get("/", protectedToken, myTransactions);
router.get("/:id", protectedToken, getTransactionById);

// 🔒 Admin/system endpoint (ensure only Admin can call this)
router.post("/", protectedToken, createTransaction);

export default router;
