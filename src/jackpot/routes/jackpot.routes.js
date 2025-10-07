import express from 'express';
import { protectedToken } from '../../common/middlewares/protectedToken.js';
import { createSymbol, getSymbols, spinJackpot } from '../controller/jackpot.controller.js';
import upload from '../../common/middlewares/symbolUpload.js';
import { authProtect} from '../../common/middlewares/authProtect.js';

const router = express.Router();

router.post('/spin', protectedToken,spinJackpot);
router.post("/symbols",upload.single("symbol"), authProtect,createSymbol);
router.get("/symbols", getSymbols);
export default router;