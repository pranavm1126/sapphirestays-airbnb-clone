import { unlink } from "node:fs/promises";
import { Router } from "express";
import Listing from "../models/Listing.js";
import Review from "../models/Review.js";
import { requireAuth } from "../middleware/auth.js";
import upload from "../middleware/upload.js";

const router = Router();
const editableFields = [
  "title", "description", "location", "country", "category", "image", "images",
  "price", "guests", "bedrooms", "beds", "baths", "amenities", "coordinates",
];

router.get("/", async (req, res, next) => {
  try {
    const { search, category, guests, minPrice, maxPrice } = req.query;
    const filter = {};
    if (category && category !== "All") filter.category = category;
    if (guests) filter.guests = { $gte: Number(guests) };
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }
    if (search?.trim()) filter.$text = { $search: search.trim() };

    const listings = await Listing.find(filter)
      .select("-reservations")
      .populate("host", "name avatar")
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({ listings });
  } catch (error) {
    return next(error);
  }
});

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    const listings = await Listing.find({ host: req.user.id }).select("-reservations").sort({ createdAt: -1 });
    return res.json({ listings });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const listing = await Listing.findById(req.params.id)
      .select("-reservations")
      .populate("host", "name avatar");
    if (!listing) return res.status(404).json({ message: "This stay could not be found" });
    const reviews = await Review.find({ listing: listing.id })
      .populate("author", "name avatar")
      .sort({ createdAt: -1 })
      .limit(30);
    return res.json({ listing, reviews });
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireAuth, upload.single("image"), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ message: "Upload a photo for this stay." });

  try {
    let coordinates;
    try {
      coordinates = JSON.parse(req.body.coordinates);
    } catch {
      const error = new Error("Coordinates must include latitude and longitude.");
      error.status = 400;
      throw error;
    }

    const values = Object.fromEntries(
      editableFields
        .filter((field) => field !== "image" && field !== "coordinates")
        .map((field) => [field, req.body[field]]),
    );
    values.coordinates = coordinates;
    values.image = `/uploads/${req.file.filename}`;
    const listing = await Listing.create({ ...values, host: req.user.id });
    return res.status(201).json({ listing });
  } catch (error) {
    try {
      await unlink(req.file.path);
    } catch (cleanupError) {
      console.error("Could not remove failed listing photo upload:", cleanupError);
    }
    return next(error);
  }
});

router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const listing = await Listing.findOne({ _id: req.params.id, host: req.user.id });
    if (!listing) return res.status(404).json({ message: "Listing not found or you are not its host" });
    for (const field of editableFields) {
      if (req.body[field] !== undefined) listing[field] = req.body[field];
    }
    await listing.save();
    return res.json({ listing });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const listing = await Listing.findOneAndDelete({ _id: req.params.id, host: req.user.id });
    if (!listing) return res.status(404).json({ message: "Listing not found or you are not its host" });
    return res.json({ message: "Listing removed" });
  } catch (error) {
    return next(error);
  }
});

export default router;
