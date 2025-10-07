// seedAdmin.js
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const seedAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const exists = await User.findOne({ email: "admin@system.com" });
    if (exists) {
      console.log("Admin already exists:", exists.email);
      process.exit();
    }

    const admin = new User({
      username: "SuperAdmin",
      email: "admin@system.com",
      password: "Admin@123", // 👈 change later
      role: "admin",
    });

    await admin.save();
    console.log("✅ Admin created successfully:", admin.email);
    process.exit();
  } catch (err) {
    console.error("❌ Error seeding admin:", err.message);
    process.exit(1);
  }
};

seedAdmin();
