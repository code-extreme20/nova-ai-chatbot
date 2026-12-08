import { Router } from "express";
import { z } from "zod";
import Conversation from "../models/Conversation.js";
import { protect } from "../middleware/auth.js";
import { generateReply, streamReply } from "../services/ai.js";

const router = Router();
router.use(protect);

// Streaming endpoint: the UI receives text chunks as soon as they are generated.
router.post("/stream/:id", async (req, res, next) => {
  try {
    const { message } = z.object({
      message: z.string().trim().min(1).max(8000)
    }).parse(req.body);

    const conversation = await Conversation.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    if (!conversation) return res.status(404).json({ message: "Conversation not found." });

    const history = conversation.messages.map(m => ({
      role: m.role,
      content: m.content
    }));

    conversation.messages.push({ role: "user", content: message });
    if (conversation.title === "New conversation") {
      conversation.title = message.slice(0, 48) + (message.length > 48 ? "…" : "");
    }
    await conversation.save();

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    let fullReply = "";

    try {
      for await (const text of streamReply(history, message)) {
        fullReply += text;
        send({ type: "token", text });
      }

      if (!fullReply.trim()) throw new Error("The AI returned an empty response. Please try again.");

      conversation.messages.push({ role: "assistant", content: fullReply });
      await conversation.save();

      const savedMessage = conversation.messages.at(-1);
      req.app.get("io")?.to(`user:${req.user._id}`).emit("assistant:complete", {
        conversationId: String(conversation._id),
        message: savedMessage
      });
      send({ type: "done", messageId: String(savedMessage._id) });
      res.end();
    } catch (aiError) {
      send({
        type: "error",
        message: aiError.message || "AI service is temporarily unavailable."
      });
      res.end();
    }
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    next(error);
  }
});

// Non-streaming endpoint retained as a fallback.
router.post("/:id", async (req, res, next) => {
  try {
    const { message } = z.object({
      message: z.string().trim().min(1).max(8000)
    }).parse(req.body);
    const conversation = await Conversation.findOne({ _id: req.params.id, user: req.user._id });
    if (!conversation) return res.status(404).json({ message: "Conversation not found." });

    const history = conversation.messages.map(m => ({ role: m.role, content: m.content }));
    conversation.messages.push({ role: "user", content: message });
    if (conversation.title === "New conversation") {
      conversation.title = message.slice(0, 48) + (message.length > 48 ? "…" : "");
    }
    await conversation.save();

    try {
      const reply = await generateReply(history, message);
      conversation.messages.push({ role: "assistant", content: reply });
      await conversation.save();
      req.app.get("io")?.to(`user:${req.user._id}`).emit("assistant:complete", {
        conversationId: String(conversation._id),
        message: conversation.messages.at(-1)
      });
      return res.json({ conversation, reply });
    } catch (aiError) {
      return res.status(502).json({
        message: aiError.message || "AI service is temporarily unavailable.",
        userMessageSaved: true
      });
    }
  } catch (e) { next(e); }
});

router.patch("/:conversationId/messages/:messageId/feedback", async (req, res, next) => {
  try {
    const { rating } = z.object({ rating: z.enum(["up", "down", "clear"]) }).parse(req.body);
    const conversation = await Conversation.findOne({ _id: req.params.conversationId, user: req.user._id });
    if (!conversation) return res.status(404).json({ message: "Conversation not found." });
    const message = conversation.messages.id(req.params.messageId);
    if (!message || message.role !== "assistant") return res.status(404).json({ message: "Assistant message not found." });
    message.feedback = rating === "clear" ? null : rating;
    await conversation.save();
    res.json({ message: "Feedback saved." });
  } catch (e) { next(e); }
});

export default router;
