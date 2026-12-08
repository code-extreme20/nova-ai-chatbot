import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ["user", "admin"], default: "user" },
  preferences: {
    theme: { type: String, enum: ["dark", "light"], default: "dark" },
    assistantName: { type: String, default: "Nova" }
  }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
