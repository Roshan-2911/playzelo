import crypto from 'crypto';

export const requestPayout = async ({ amount, account }) => {
  // In prod: hit payout provider (RazorpayX/Stripe Connect)
  const id = 'payout_' + crypto.randomBytes(6).toString('hex');
  return { id, status: 'processing' };
};
