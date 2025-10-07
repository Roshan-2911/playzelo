import jwt from 'jsonwebtoken';
import { StatusCodes } from 'http-status-codes';
import User from '../models/User.js';

export const protectedToken = async (req, res, next) => {
  try {
    const hdr = req.headers.authorization || '';
    const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
    if (!token) return res.status(StatusCodes.UNAUTHORIZED).json({ message:'No token' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user || user.blocked) return res.status(StatusCodes.UNAUTHORIZED).json({ message:'Invalid user' });
    req.user = user;
    next();
  } catch (e) {
    res.status(StatusCodes.UNAUTHORIZED).json({ message:'Auth failed' });
  }
};

export const signToken = (user) =>
  jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '7d' });

export const isUser = (req, res, next) => {
  if (req.user && req.user.role === "User") {
    return next();
  }
  return res.status(403).json({ success: false, message: "Access denied. Users only." });
};
