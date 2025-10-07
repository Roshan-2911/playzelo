import express from "express";
import { createKYC, getMyKYC, getAllKYC, updateKYCStatus } from "../controllers/kyc.controller.js";
import { protectedToken } from "../middlewares/protectedToken.js";
import { authProtect, isAdmin } from "../middlewares/authProtect.js";

const router = express.Router();

// User
router.post("/", protectedToken, createKYC);
router.get("/me", protectedToken, getMyKYC);

// Admin
router.get("/",protectedToken,  getAllKYC);
router.put("/:id/status",authProtect,isAdmin,  updateKYCStatus);

export default router;
