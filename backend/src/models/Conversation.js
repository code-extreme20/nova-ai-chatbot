import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true, maxlength: 20000 },
  feedback: { type: String, enum: ["up", "down", null], default: null }
}, { timestamps: true });

const conversationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, default: "New conversation", maxlength: 100 },
  messages: [messageSchema]
}, { timestamps: true });

conversationSchema.index({ user: 1, updatedAt: -1 });
export default mongoose.model("Conversation", conversationSchema);
