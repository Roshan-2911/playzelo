import KYC from "../models/KYC.js";

export const createKYC = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      fullName,
      dob,
      aadhaarNumber,
      panNumber,
      bankAccount,
      ifscCode,
    } = req.body;

    // ✅ Check if user already submitted KYC
    const existing = await KYC.findOne({userId });
    if (existing) {
      return res.status(400).json({ success: false, message: "KYC already submitted" });
    }

    const kyc = await KYC.create({
      userId,
      fullName,
      dob,
      aadhaarNumber,
      panNumber,
      bankAccount,
      ifscCode,
    });

    res.json({ success: true, message: "KYC submitted successfully", kyc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 📌 Get Logged-in User KYC
export const getMyKYC = async (req, res) => {
  try {
    const userId = req.user.id;
    const kyc = await KYC.findOne({userId })
     .populate("userId", "username email")
      .sort({ createdAt: -1 });;

    if (!kyc) {
      return res.status(404).json({ success: false, message: "No KYC found" });
    }

    res.json({ success: true, kyc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 📌 Admin: Get All KYC Requests
export const getAllKYC = async (req, res) => {
  try {
    const kycs = await KYC.find()
      .populate("userId", "username email")
      .sort({ createdAt: -1 });

    res.json({ success: true, kycs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 📌 Admin: Update KYC Status (verify/reject)
export const updateKYCStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;

    if (!["verified", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const kyc = await KYC.findByIdAndUpdate(
      id,
      { status, remarks },
      { new: true }
    ).populate("userId", "username email");

    if (!kyc) {
      return res.status(404).json({ success: false, message: "KYC not found" });
    }

    res.json({ success: true, message: `KYC ${status}`, kyc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
