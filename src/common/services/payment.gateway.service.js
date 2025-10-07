import crypto from 'crypto';

const provider = process.env.PG_PROVIDER || 'razorpay';

export const createOrder = async ({ amount, currency='INR', receipt }) => {
  // Stubbed create-order for Razorpay-like API
  // In prod: call provider SDK/API
  const orderId = `order_${Date.now()}`;
  return { id: orderId, amount, currency, receipt, status: 'created' };
};

export const verifyWebhook = (rawBody, receivedSig) => {
  // HMAC (hex) verify using PG_WEBHOOK_SECRET
  const secret = process.env.PG_WEBHOOK_SECRET;
  const hmac = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return hmac === receivedSig;
};
