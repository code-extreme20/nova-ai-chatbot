import { Router } from "express";
import User from "../models/User.js";
import Conversation from "../models/Conversation.js";
import { protect, adminOnly } from "../middleware/auth.js";
const router = Router();
router.get("/overview", protect, adminOnly, async (_req, res, next) => {
  try {
    const [users, conversations, messageStats, recentUsers] = await Promise.all([
      User.countDocuments(),
      Conversation.countDocuments(),
      Conversation.aggregate([{ $project: { count: { $size: "$messages" } } }, { $group: { _id: null, total: { $sum: "$count" } } }]),
      User.find().select("name email createdAt").sort({ createdAt: -1 }).limit(8)
    ]);
    res.json({ users, conversations, messages: messageStats[0]?.total || 0, recentUsers });
  } catch (e) { next(e); }
});
export default router;
