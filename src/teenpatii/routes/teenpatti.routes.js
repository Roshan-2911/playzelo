import express from 'express';
import { protectedToken } from '../../common/middlewares/protectedToken.js';
import { getStatus, playerAction, startGame } from '../controllers/teenpatti.controller.js';

const router = express.Router();
router.post('/start/:tableId', protectedToken,startGame);
router.get('/status/:tableId', protectedToken,getStatus );
router.post('/action/:tableId', protectedToken,playerAction);

export default router;
