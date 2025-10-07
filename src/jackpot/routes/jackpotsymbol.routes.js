// routes/jackpot.js
const express = require('express');
const router = express.Router();
const User = require('../../models/user/User');
const GameRound = require('../models/GameRound');
const Transaction = require('../../models/user/Transaction');
const redis = require('../redisClient');
const { withUserLock } = require('../redisClient');
const mongoose = require('mongoose');

const IMAGES = ['img1','img2','img3','img4','img5','img6'];
const crypto = require('crypto');
function secureInt(n){ return crypto.randomInt(0,n); }
function spinImages(){ return Array.from({length:4}, ()=>IMAGES[secureInt(IMAGES.length)]); }
const MULTIPLIER = 10; // win multiplier: example

router.post('/spin', async (req, res) => {
  const { userId, betAmount } = req.body;
  try {
    // lock to avoid concurrency
    const result = await withUserLock(redis, userId, async () => {
      const session = await mongoose.startSession();
      session.startTransaction();
      try {
        const user = await User.findById(userId).session(session);
        if(!user) throw new Error('User not found');
        if(user.wallet < betAmount) throw new Error('Insufficient balance');

        // debit wallet
        user.wallet -= betAmount;
        await user.save({ session });

        // create round
        const images = spinImages();
        let isWin = images.every(v => v === images[0]);
        let payout = 0;
        if(isWin) payout = betAmount * MULTIPLIER;

        const round = await GameRound.create([{
          user: user._id,
          betAmount,
          images,
          result: isWin ? 'WIN':'LOSE',
          payoutAmount: payout
        }], { session });

        // create transaction: debit for bet
        await Transaction.create([{
          user: user._id,
          type: 'DEBIT',
          amount: betAmount,
          status: 'SUCCESS',
          provider: 'wallet',
          meta: { roundId: round[0]._id }
        }], { session });

        if(isWin){
          // credit payout
          user.wallet += payout;
          await user.save({ session });

          await Transaction.create([{
            user: user._id,
            type: 'CREDIT',
            amount: payout,
            status: 'SUCCESS',
            provider: 'game',
            meta: { roundId: round[0]._id }
          }], { session });
        }

        await session.commitTransaction();
        session.endSession();

        return {
          roundId: round[0]._id,
          images,
          result: isWin ? 'WIN':'LOSE',
          payout,
          balance: user.wallet
        };
      } catch (err) {
        await session.abortTransaction();
        session.endSession();
        throw err;
      }
    });

    return res.json({ success: true, data: result });
  } catch (err) {
    if(err.message === 'Locked') return res.status(423).json({ success:false, message: 'Please try again' });
    return res.status(400).json({ success:false, message: err.message });
  }
});

module.exports = router;
