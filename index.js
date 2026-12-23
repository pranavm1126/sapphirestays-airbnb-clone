import "dotenv/config";
import mongoose from "mongoose";
import app from "./app.js";

const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  throw new Error("MONGODB_URI is required");
}
if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is required");
}

await mongoose.connect(mongoUri);
console.log(`Connected to MongoDB database "${mongoose.connection.name}"`);
app.listen(port, () => {
  console.log(`Sapphire Stays API listening on port ${port}`);
});
