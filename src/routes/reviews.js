import { Router } from "express";
import Booking from "../models/Booking.js";
import Listing from "../models/Listing.js";
import Review from "../models/Review.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { bookingId, rating, comment } = req.body;
    if (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5 ||
        !comment?.trim() || comment.trim().length > 1000) {
      return res.status(400).json({ message: "Add a rating from 1 to 5 and a comment of up to 1000 characters" });
    }
    const booking = await Booking.findOne({
      _id: bookingId,
      guest: req.user.id,
      status: "confirmed",
      checkOut: { $lte: new Date() },
    });
    if (!booking) return res.status(403).json({ message: "Reviews are available after a completed stay" });
    const review = await Review.create({
      listing: booking.listing,
      booking: booking.id,
      author: req.user.id,
      rating: Number(rating),
      comment: comment.trim(),
    });
    const stats = await Review.aggregate([
      { $match: { listing: booking.listing } },
      { $group: { _id: "$listing", average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    await Listing.updateOne(
      { _id: booking.listing },
      { $set: { rating: stats[0]?.average || 0, reviewCount: stats[0]?.count || 0 } },
    );
    await review.populate("author", "name avatar");
    return res.status(201).json({ review });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "You have already reviewed this stay" });
    return next(error);
  }
});

export default router;
