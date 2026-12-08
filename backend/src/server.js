import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import conversationRoutes from "./routes/conversations.js";
import chatRoutes from "./routes/chat.js";
import settingsRoutes from "./routes/settings.js";
import adminRoutes from "./routes/admin.js";
import { protect } from "./middleware/auth.js";

const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.CLIENT_URL || "http://localhost:3000";
const io = new Server(server, { cors: { origin: allowedOrigin, methods: ["GET", "POST"] } });
app.set("io", io);

app.use(helmet());
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 180, standardHeaders: "draft-7", legacyHeaders: false }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "Nova AI API" }));

app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/admin", adminRoutes);

io.use((socket, next) => {
  try {
    const jwt = socket.handshake.auth?.token;
    if (!jwt) return next(new Error("Authentication required"));
    import("jsonwebtoken").then(({ default: jsonwebtoken }) => {
      try {
        const payload = jsonwebtoken.verify(jwt, process.env.JWT_SECRET);
        socket.data.userId = payload.id;
        next();
      } catch { next(new Error("Invalid session")); }
    });
  } catch { next(new Error("Invalid session")); }
});
io.on("connection", socket => socket.join(`user:${socket.data.userId}`));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.name === "ZodError") return res.status(400).json({ message: err.issues?.[0]?.message || "Invalid input." });
  if (err.name === "CastError") return res.status(400).json({ message: "Invalid resource ID." });
  res.status(500).json({ message: err.message || "Something went wrong." });
});

const port = Number(process.env.PORT || 5000);
connectDB().then(() => server.listen(port, () => console.log(`Nova API running on ${port}`)))
  .catch(error => { console.error("Startup failed:", error.message); process.exit(1); });
