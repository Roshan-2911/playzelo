import Bird from "../models/Bird.js";

export const createBird = async (req, res) => {
  try {
    const { name, multiplier, probability } = req.body;
    const birdImage = req.file ? req.file.filename:"not available"
    if (!req.file) {
      return res.status(400).json({ message: "Image is required" });
    }
 
    const newSymbol = new Bird({
      name,
      multiplier,
      probability,
      birdImage
    });
 
    await newSymbol.save();
    res.status(201).json({
      message: 'Symbol uploaded successfully',
      symbol: newSymbol
    });
  } catch (err) {
    res.status(500).json({
      message: 'Upload failed',
      error: err.message
    });
  }
};
 
// Get all symbols
export const getSymbols = async (req, res) => {
  try {
    const symbols = await Bird.find();
    res.json(symbols);
  } catch (err) {
    res.status(500).json({
      message: 'Failed to fetch symbols',
      error: err.message
    });
  }
};