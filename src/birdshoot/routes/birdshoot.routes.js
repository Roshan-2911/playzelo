import express from 'express';
import { shootBird, startBet } from '../controller/birdshoot.controller.js';
import { protectedToken } from '../../common/middlewares/protectedToken.js';

const router = express.Router();

router.post('/bet',protectedToken, startBet);
 
// Route: Shoot bird
router.post('/shoot',protectedToken, shootBird);

export default router;
