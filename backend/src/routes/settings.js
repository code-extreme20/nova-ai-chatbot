import { Router } from "express";
import { z } from "zod";
import { protect } from "../middleware/auth.js";
const router = Router();
router.patch("/", protect, async (req, res, next) => {
  try {
    const preferences = z.object({
      theme: z.enum(["dark", "light"]).optional(),
      assistantName: z.string().trim().min(2).max(24).optional()
    }).parse(req.body);
    req.user.preferences = { ...req.user.preferences.toObject(), ...preferences };
    await req.user.save();
    res.json({ preferences: req.user.preferences });
  } catch (e) { next(e); }
});
export default router;
