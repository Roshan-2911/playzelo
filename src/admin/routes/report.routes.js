import express from "express";
import { gameReport } from "../controllers/reportController.js";
import { authProtect } from "../../common/middlewares/authProtect.js";

const router = express.Router();

router.get("/game-report", authProtect, gameReport);

export default router;
