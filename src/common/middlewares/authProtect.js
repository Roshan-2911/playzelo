import jwt from 'jsonwebtoken';
import { StatusCodes } from 'http-status-codes';
import Admin from '../../admin/models/Admin.js';

export const authProtect = async (req, res, next) => {
  try {
    const hdr = req.headers.authorization || '';
    const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
    if (!token) return res.status(StatusCodes.UNAUTHORIZED).json({ message:'No token' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await Admin.findById(payload.id);
    if (!user || user.blocked) return res.status(StatusCodes.UNAUTHORIZED).json({ message:'Invalid user' });
    req.user = user;
    next();
  } catch (e) {
    res.status(StatusCodes.UNAUTHORIZED).json({ message:'Auth failed' });
  }
};

// ✅ check admin role
export const isAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'Admin') {
    return res.status(403).json({ success: false, message: "Access denied. Admin only." });
  }
  next();
};