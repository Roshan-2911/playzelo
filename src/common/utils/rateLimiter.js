import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skipFailedRequests: false,
  validate: {
    trustProxy: false,
  }
});

export default limiter;
