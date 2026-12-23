import mongoose from "mongoose";
import app from "./app.js";

export default async function handler(req, res) {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    return res.status(500).json({
      message: "MONGODB_URI is not configured.",
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      message: "JWT_SECRET is not configured.",
    });
  }

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(mongoUri);
  }

  return app(req, res);
}
