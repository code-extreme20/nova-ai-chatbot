import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";

const router = Router();
const signupSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().email().max(120),
  password: z.string().min(8).max(72)
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role, preferences: user.preferences };
}
function tokenFor(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
}

router.post("/signup", async (req, res, next) => {
  try {
    const data = signupSchema.parse(req.body);
    const email = data.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ message: "An account with this email already exists." });
    const password = await bcrypt.hash(data.password, 12);
    const user = await User.create({ ...data, email, password });
    res.status(201).json({ token: tokenFor(user), user: publicUser(user) });
  } catch (e) { next(e); }
});

router.post("/login", async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() }).select("+password");
    if (!user || !(await bcrypt.compare(data.password, user.password))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    res.json({ token: tokenFor(user), user: publicUser(user) });
  } catch (e) { next(e); }
});

router.get("/me", protect, (req, res) => res.json({ user: publicUser(req.user) }));
export default router;
