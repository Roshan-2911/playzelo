export const gameReport = async (req, res) => {
  try {
    const report = await Transaction.aggregate([
      { $match: { type: { $in: ["GAME_BET", "GAME_WIN"] } } },
      {
        $group: {
          _id: { user: "$userId", game: "$game" },
          totalBet: { $sum: { $cond: [{ $eq: ["$type", "GAME_BET"] }, "$amount", 0] } },
          totalWin: { $sum: { $cond: [{ $eq: ["$type", "GAME_WIN"] }, "$amount", 0] } },
        }
      },
      {
        $project: {
          userId: "$_id.user",
          game: "$_id.game",
          totalBet: 1,
          totalWin: 1,
          netProfit: { $subtract: ["$totalWin", "$totalBet"] } // ✅ user profit/loss
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user"
        }
      },
      { $unwind: "$user" },
      {
        $project: {
          game: 1,
          totalBet: 1,
          totalWin: 1,
          netProfit: 1,
          username: "$user.username",
          email: "$user.email"
        }
      }
    ]);

    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
