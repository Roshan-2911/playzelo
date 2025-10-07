import { protectedToken } from "../../common/middlewares/protectedToken.js";
import { cashout, getState, placeBet, rollStakedDice } from "../controller/stakedice.controller.js";
import express from "express";

const router = express.Router();

router.use((req, res, next) => {
  if (!global.mockUser) {
    // Initialize fake user once
    global.mockUser = {
      balance: 1000,
      betAmount: 0,
      currentWinning: 0,
      betActive: false
    };
  }
 
  req.user = global.mockUser;
  next();
});

router.get('/state',protectedToken, getState);
router.post('/bet',protectedToken, placeBet);
router.post('/roll',protectedToken, rollStakedDice);
router.post('/cashout', cashout);
 
export default router;