import express from 'express';
import { authProtect } from '../../common/middlewares/authProtect.js';
import upload from '../../common/middlewares/birdSymbol.js';
import { createBird, getSymbols } from '../controller/bird.controller.js';

const router = express.Router();
// ✅ Routes
router.post('/create',authProtect, upload.single('birdImage'), createBird);
router.get('/', getSymbols);
 
export default router;