import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { asyncWrap, AppError } from '../src/utils/errors.js';
import { createOrder, verifyWebhook } from '../services/paymentGateway.js';
import { walletAdjust, getWallet } from '../utils/money.js';

const router = Router();

// Create a payment order
router.post('/deposit/create-order', auth, asyncWrap(async (req,res)=>{
  const { amount } = req.body; // in rupees or paise, choose one convention
  if (!amount || amount <= 0) throw new AppError('Invalid amount');
  // AML: daily deposit limit
  const max = Number(process.env.DAILY_DEPOSIT_LIMIT || 200000);
  if (amount > max) throw new AppError(`Amount exceeds daily limit ${max}`);

  const order = await createOrder({ amount, currency:'INR', receipt: `rcpt_${req.user._id}_${Date.now()}` });
  res.json({ order });
}));

// Webhook to confirm payment
// NOTE: add this before app.json() middleware (use app.use('/payments/webhook', rawBodyParser, ...))
router.post('/webhook', async (req,res)=>{
  try {
    const rawBody = req.body;                 // raw buffer
    const sig = req._signature || '';
    if (!verifyWebhook(rawBody, sig)) return res.status(400).send('bad signature');

    // Parse event from provider (here assume JSON)
    const str = rawBody.toString('utf8');
    const event = JSON.parse(str);

    // Example event shape:
    // { type:'payment.captured', data:{ order_id, amount, currency, notes:{ userId } } }
    if (event.type === 'payment.captured') {
      const userId = event?.data?.notes?.userId;
      const amount = Number(event?.data?.amount || 0);
      if (userId && amount>0) {
        // Idempotency with extRef=order_id
        await walletAdjust({ userId, amount: +amount, type: 'DEPOSIT', meta: { via:'gateway' }, extRef: event.data.order_id });
      }
    }
    res.json({ ok:true });
  } catch (e) {
    console.error('webhook error', e);
    res.status(200).json({ ok:true }); // reply 200 to avoid retries storm; log and reconcile via CRON
  }
});

// Get wallet & transactions
router.get('/wallet', auth, asyncWrap(async (req,res)=>{
  const w = await getWallet(req.user._id);
  res.json({ balance: w.balance });
}));

export default router;
