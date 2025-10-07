import { Router } from 'express';
import { protectedToken } from '../../common/middlewares/protectedToken.js';
import { createTable, joinTable, leaveTable, tableList } from '../controllers/table.controller.js';


const router = Router();

// create table
router.post('/create',protectedToken,createTable );

// list tables
router.get('/',protectedToken,tableList );

// join table
router.post('/join/:tableId',joinTable);

// leave
router.post('/leave/:tableId',leaveTable);

export default router;
