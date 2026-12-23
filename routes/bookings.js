import { Router } from "express";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Listing from "../models/Listing.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/mine", async (req, res, next) => {
  try {
    const bookings = await Booking.find({ guest: req.user.id })
      .populate("listing", "title location image price")
      .populate("host", "name")
      .sort({ checkIn: 1 });
    return res.json({ bookings });
  } catch (error) {
    return next(error);
  }
});

router.get("/hosting", async (req, res, next) => {
  try {
    const bookings = await Booking.find({ host: req.user.id })
      .populate("listing", "title location image")
      .populate("guest", "name email")
      .sort({ createdAt: -1 });
    return res.json({ bookings });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  let claimedListingId;
  let bookingId;
  try {
    const { listingId, checkIn, checkOut, guests } = req.body;
    const start = new Date(checkIn);
    const end = new Date(checkOut);
    const partySize = Number(guests);
    if (!mongoose.isValidObjectId(listingId) || !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) || start >= end || start < new Date(new Date().setHours(0, 0, 0, 0))) {
      return res.status(400).json({ message: "Choose valid future check-in and check-out dates" });
    }
    const listing = await Listing.findById(listingId).select("host price guests");
    if (!listing) return res.status(404).json({ message: "This stay is no longer available" });
    if (listing.host.equals(req.user._id)) return res.status(403).json({ message: "You cannot book your own listing" });
    if (!Number.isInteger(partySize) || partySize < 1 || partySize > listing.guests) {
      return res.status(400).json({ message: `This stay accommodates up to ${listing.guests} guests` });
    }

    bookingId = new mongoose.Types.ObjectId();
    const claim = await Listing.updateOne(
      {
        _id: listingId,
        reservations: { $not: { $elemMatch: { checkIn: { $lt: end }, checkOut: { $gt: start } } } },
      },
      { $push: { reservations: { bookingId, checkIn: start, checkOut: end } } },
    );
    if (claim.modifiedCount !== 1) {
      return res.status(409).json({ message: "Those dates were just booked. Please choose another set of dates." });
    }
    claimedListingId = listingId;

    const nights = Math.ceil((end - start) / 86400000);
    const booking = await Booking.create({
      _id: bookingId,
      listing: listingId,
      guest: req.user.id,
      host: listing.host,
      checkIn: start,
      checkOut: end,
      guests: partySize,
      totalPrice: nights * listing.price,
    });
    return res.status(201).json({ booking });
  } catch (error) {
    if (claimedListingId && bookingId) {
      await Listing.updateOne(
        { _id: claimedListingId },
        { $pull: { reservations: { bookingId } } },
      );
    }
    return next(error);
  }
});

router.patch("/:id/cancel", async (req, res, next) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, guest: req.user.id, status: "confirmed" });
    if (!booking) return res.status(404).json({ message: "Booking not found or already cancelled" });
    if (booking.checkIn <= new Date()) {
      return res.status(400).json({ message: "A stay that has started can no longer be cancelled" });
    }
    booking.status = "cancelled";
    await booking.save();
    await Listing.updateOne(
      { _id: booking.listing },
      { $pull: { reservations: { bookingId: booking._id } } },
    );
    return res.json({ booking });
  } catch (error) {
    return next(error);
  }
});

export default router;
