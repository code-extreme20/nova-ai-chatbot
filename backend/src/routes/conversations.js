import { Router } from "express";
import { z } from "zod";
import Conversation from "../models/Conversation.js";
import { protect } from "../middleware/auth.js";

const router = Router();
router.use(protect);

router.get("/", async (req, res, next) => {
  try {
    const items = await Conversation.find({ user: req.user._id })
      .select("title updatedAt createdAt").sort({ updatedAt: -1 }).limit(100);
    res.json({ conversations: items });
  } catch (e) { next(e); }
});

router.post("/", async (req, res, next) => {
  try {
    const conversation = await Conversation.create({ user: req.user._id, title: "New conversation" });
    res.status(201).json({ conversation });
  } catch (e) { next(e); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({ _id: req.params.id, user: req.user._id });
    if (!conversation) return res.status(404).json({ message: "Conversation not found." });
    res.json({ conversation });
  } catch (e) { next(e); }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const { title } = z.object({ title: z.string().trim().min(1).max(100) }).parse(req.body);
    const conversation = await Conversation.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id }, { title }, { new: true }
    );
    if (!conversation) return res.status(404).json({ message: "Conversation not found." });
    res.json({ conversation });
  } catch (e) { next(e); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const result = await Conversation.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: "Conversation not found." });
    res.json({ message: "Conversation deleted." });
  } catch (e) { next(e); }
});

export default router;
