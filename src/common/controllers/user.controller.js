import { signToken } from "../middlewares/protectedToken.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
// import { generateEmailOtp } from "../utils/generateOtp.js";
// import transporter from "../../../config/mailer.js";

// 👉 Register
export const register = async (req, res) => {
  try {
    const { username, email,dob,country,address,city, password } = req.body;
    const profileImage = req.file ? req.file.filename : "not available";
    const exist = await User.findOne({ $or: [{ email }, { username }] });
    if (exist) return res.status(400).json({ msg: "User already exists" });

    const user = new User({ username, email, password,dob,country,address,city, profileImage });
    await user.save();
    return res.status(201).json({success: true,message: "Register successfully",data:user,});
  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};

// 👉 Login
export const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ username });
    if (!user) return res.status(404).json({ msg: "User not found" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ msg: "Invalid credentials" });

    const token = signToken(user);

    res.status(200).json({
      message: "Login success",
      token,
      data: user,
    });
  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};
 
// 👉 Get Profile
export const profile = async (req, res) => {
  const userId=req.user.id;
  try {
    const user = await User.findById(userId).select("-password");
    res.status(200).json({
      message: "Login success",
      status: "success",
      data: user,
    });
  } catch (err) {
    res.status(500).json({ msg: err.message,status: "error" });
  }
};

// 👉 Get All Users
export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select("-password");
  res.status(201).json({ msg: "All users successfully",status: "success",data: users });
  } catch (err) {
    res.status(500).json({ msg: err.message,status: "error" });
  }
};

// 👉 Get Single User
export const getSingleUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");
    if (!user) return res.status(404).json({ msg: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};

// 👉 Delete User
export const deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ msg: "User not found" });
    await user.remove();
    res.json({ msg: "User removed" });
  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};
// update profile
export const updateProfile = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(400).json({ message: 'User ID is required', status: false });
        }
        const { username, mobile, email,dob,country,address,city } = req.body;

        const profileImage = req.file?.filename;

        // Find the user in the database
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ message: 'User not found', status: false });
        }

        // Update fields if provided
        user.username = username || user.username;
        user.mobile = mobile || user.mobile;
        user.email = email || user.email;
        user.dob = dob || user.dob;
        user.country = country || user.country;
        user.address = address || user.address;
        user.city = city || user.city;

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


// //------------------< SEND OTP RESET PASSWORD >------------------//
// let virtualOtp = null;
// let virtualid;
// export const otpResetPassword = async (req, res) => {
//     try {
//         const { email } = req.body;
//         if (!email) {
//             return res.status(400).json({ message: 'Email is required.', status: false, data: null });
//         }
//         const userInfo = await User.findOne({ email });
//         if (!userInfo) {
//             return res.status(404).json({ message: 'Email is not registered. Please sign up.', status: false, data: null });
//         }
//         virtualid = userInfo._id;
//         const newOtp = generateEmailOtp();
//         virtualOtp = newOtp;

//         await transporter.sendMail({
//             from: process.env.EMAIL_FROM,
//             to: email,
//             subject: "OTP to reset password",
//             text: `Your OTP is: ${newOtp}.`
//         });
//         return res.status(200).json({ message: 'OTP sent to your email. Please check your inbox.', status: true, data: null });
//     } catch (error) {
//         console.error('Error sending OTP email:', error);
//         return res.status(500).json({ message: 'Internal server error.', status: false, data: null });
//     }
// };
// //------------------< CHANGE PASSWORD OTP >------------------//
// export const changePasswordByOtp = async (req, res) => {
//     try {
//         let otpAttempts = 0;
//         const { password, confirmPassword, otp } = req.body;
//         if (!password || !confirmPassword || !otp) {
//             return res.status(400).json({ message: 'All fields are mandatory', status: false, data: null });
//         }
//         if (otpAttempts >= 3) {
//             virtualOtp = null;
//             return res.status(400).json({ message: 'Your OTP has expired', status: false, data: null });
//         }
//         if (virtualOtp !== otp) {
//             otpAttempts++;
//             return res.status(400).json({ message: 'OTP does not match. Please enter the correct OTP', status: false, data: null });
//         }
//         if (password !== confirmPassword) {
//             return res.status(400).json({ message: "Passwords do not match", status: false, data: null });
//         }
//         const newHashedPassword = await bcrypt.hash(password, 10);
//         const update = { password: newHashedPassword };
//         const updatedUser = await User.findByIdAndUpdate(virtualid, update, { new: true });
//         if (!updatedUser) {
//             return res.status(404).json({ message: "Recruiter not found", status: false, data: null });
//         }
//         virtualOtp = null;
//         otpAttempts = 0;
//         return res.status(200).json({ message: "Password changed successfully", status: true, data: updatedUser });
//     } catch (error) {
//         console.error("Error changing password:", error);
//         return res.status(500).json({ message: 'Internal Server Error', status: false, data: null });
//     }
// };