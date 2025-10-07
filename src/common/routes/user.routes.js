import express from "express";
import {  getAllUsers, login, profile, register, updateProfile } from "../controllers/user.controller.js";
import { protectedToken } from "../middlewares/protectedToken.js";
import upload from "../middlewares/uploadProfile.js";
const router = express.Router();

router.post('/register',upload.single('profileImage'), register);
router.post('/login', login);
router.get('/profile',protectedToken, profile);
router.put('/update',protectedToken, upload.single('profileImage'), updateProfile);
// router.post('/reset-otp-pass', otpResetPassword);
// router.post('/change-otp-pass/verify', changePasswordByOtp);
router.get('/all', getAllUsers);

export default router;
