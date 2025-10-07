// routes/admin.routes.js
import express from "express";

import { adminLogin, createAdmin, profile } from "../controllers/admin.controller.js";
import upload from "../../common/middlewares/uploadProfile.js";

const router = express.Router();

// Super-admin can create admin
router.post("/create",upload.single("profileImage"),createAdmin);
router.post("/login", adminLogin);
router.get("/profile", profile);

export default router;
