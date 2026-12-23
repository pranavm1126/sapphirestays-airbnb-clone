import mongoose from "mongoose";

const reservationSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, required: true },
  checkIn: { type: Date, required: true },
  checkOut: { type: Date, required: true },
}, { _id: false });

const listingSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, maxlength: 3000 },
  location: { type: String, required: true, trim: true },
  country: { type: String, default: "" },
  category: { type: String, default: "Design", index: true },
  image: { type: String, required: true },
  images: { type: [String], default: [] },
  price: { type: Number, required: true, min: 1 },
  guests: { type: Number, default: 2, min: 1, max: 30 },
  bedrooms: { type: Number, default: 1, min: 0 },
  beds: { type: Number, default: 1, min: 1 },
  baths: { type: Number, default: 1, min: 1 },
  amenities: { type: [String], default: [] },
  coordinates: {
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
  },
  host: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  rating: { type: Number, default: 0, min: 0, max: 5 },
  reviewCount: { type: Number, default: 0 },
  reservations: { type: [reservationSchema], default: [] },
}, { timestamps: true });

listingSchema.index({ location: "text", title: "text", description: "text" });

export default mongoose.model("Listing", listingSchema);
