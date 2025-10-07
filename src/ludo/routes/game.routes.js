import express from 'express';
import { autoMatchGeneral, roomInfo, rollDice, moveToken, declareWinner } from '../controllers/game.controller.js';
import { protectedToken } from '../../common/middlewares/protectedToken.js';
const router = express.Router();

router.post('/automatch', protectedToken, autoMatchGeneral);
router.get('/:roomId', roomInfo);
router.post('/roll-dice/:roomId', protectedToken, rollDice);
router.post('/move-token/:roomId', protectedToken, moveToken);
router.post('/declare-winner/:roomId', protectedToken, declareWinner);

export default router;
