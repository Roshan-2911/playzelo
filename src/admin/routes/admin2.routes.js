import { Router } from 'express';
import { asyncWrap, AppError } from '../src/utils/errors.js';
import Withdrawal from '../../models/Withdrawal.js';
import { requestPayout } from '../services/payoutService.js';

// Dummy admin auth; replace with real RBAC
const adminOnly = (req,res,next)=>{
  const hdr = req.headers['x-admin'];
  if (hdr === 'true') return next();
  return res.status(403).json({ message:'Admin only' });
};

const router = Router();

// list pending withdrawals
router.get('/withdrawals', adminOnly, asyncWrap(async (_req,res)=>{
  const list = await Withdrawal.find({ status: 'PENDING' }).sort('createdAt').limit(100);
  res.json(list);
}));

// approve
router.post('/withdrawals/:id/approve', adminOnly, asyncWrap(async (req,res)=>{
  const wd = await Withdrawal.findById(req.params.id);
  if (!wd || wd.status !== 'PENDING') throw new AppError('Invalid withdrawal',400);
  // trigger payout
  const payout = await requestPayout({ amount: wd.amount, account: wd.meta?.account });
  wd.status = 'APPROVED';
  wd.extRef = payout.id;
  await wd.save();
  res.json(wd);
}));

// mark paid / failed (webhook in prod)
router.post('/withdrawals/:id/mark-paid', adminOnly, asyncWrap(async (req,res)=>{
  const wd = await Withdrawal.findById(req.params.id);
  if (!wd || wd.status!=='APPROVED') throw new AppError('Invalid',400);
  wd.status = 'PAID'; await wd.save();
  res.json(wd);
}));

router.post('/withdrawals/:id/reject', adminOnly, asyncWrap(async (req,res)=>{
  const { reason } = req.body;
  const wd = await Withdrawal.findById(req.params.id);
  if (!wd || wd.status!=='PENDING') throw new AppError('Invalid',400);
  wd.status = 'REJECTED';
  wd.reason = reason || 'Rejected by admin';
  await wd.save();
  res.json(wd);
}));

export default router;
