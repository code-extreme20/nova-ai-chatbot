
import mongoose from "mongoose";
import dns from "node:dns";

export async function connectDB() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing");
  }

  // Fix Node.js SRV DNS resolution issue
  dns.setServers(["8.8.8.8", "1.1.1.1"]);

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000,
  });

  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}
