import express from 'express';
import { autoMatchGeneral, roomInfo, rollDice, moveToken, declareWinner } from '../controllers/ludo.controller.js';
import { protectedToken } from '../../common/middlewares/protectedToken.js';
import { authProtect} from '../../common/middlewares/authProtect.js';
const router = express.Router();

router.post('/automatch', protectedToken, autoMatchGeneral);
router.get('/:roomId',authProtect,roomInfo);
router.post('/roll-dice/:roomId', protectedToken, rollDice);
router.post('/move-token/:roomId', protectedToken, moveToken);
router.post('/declare-winner/:roomId', protectedToken, declareWinner);

export default router;
