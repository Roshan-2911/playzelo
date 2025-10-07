import express from 'express';

export const rawBodyParser = express.raw({ type: '*/*' });

export const extractSignature = (headerName='x-razorpay-signature') => (req,res,next)=>{
  req._signature = req.headers[headerName] || '';
  next();
};
