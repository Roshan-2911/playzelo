import Admin from "../models/Admin.js";
import jwt from "jsonwebtoken";

// ✅ Create Admin
export const createAdmin = async (req, res) => {
  try {
    const { username, email, password } = req.body;
 const profileImage = req.file ? req.file.filename : "not available";
    // Check if email already exists
    const exists = await Admin.findOne({ email });
    if (exists) {
      return res.status(400).json({ success: false, message: "Admin already exists with this email" });
    }

    const admin = new Admin({  
      username,
      email,
      password,
      profileImage,
      role: "admin",
    });

    await admin.save();

    res.status(201).json({
      success: true,
      message: "Admin created successfully",
      data:admin,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Admin Login
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check if admin exists
    const admin = await Admin.findOne({ email });
    if (!admin) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    // Check password
    const isMatch = await admin.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: "Invalid credentials" });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: admin._id, role: admin.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      success: true,
      message: "Admin login successful",
      token,
      admin: {
        id: admin._id,
        username: admin.username,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
// admin profile
export const profile = async (req, res) => {
  const userId=req.user.id;
  try {
    const user = await Admin.findById(userId).select("-password");
    res.status(200).json({
      message: "Login success",
      status: "success",
      data: user,
    });
  } catch (err) {
    res.status(500).json({ msg: err.message,status: "error" });
  }
};
// update profile
export const updateProfile = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(400).json({ message: 'User ID is required', status: false });
        }
        const { username, mobile, email, } = req.body;

        const profileImage = req.file?.filename;

        // Find the user in the database
        const user = await Admin.findById(userId);
        if (!user) {
            return res.status(404).json({ message: 'User not found', status: false });
        }

        // Update fields if provided
        user.username = username || user.username;
        user.mobile = mobile || user.mobile;
        user.email = email || user.email;

        // Update profile image if provided
        if (profileImage) {
            user.profileImage = profileImage;
        }
        // Save the updated user data to the database
        const updatedUser = await user.save();
        return res.status(200).json({
            message: 'Profile updated successfully!',
            status: true,
            data: updatedUser,
        });
    } catch (error) {
        console.error('Error in updateProfile:', error);
        return res.status(500).json({ message: 'Internal Server Error', status: false });
    }
};