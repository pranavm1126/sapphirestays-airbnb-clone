import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "./models/User.js";
import Listing from "./models/Listing.js";

if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
await mongoose.connect(process.env.MONGODB_URI);

const email = "host@sapphirestays.test";
let host = await User.findOne({ email });
if (!host) {
  host = await User.create({
    name: "Sapphire Host",
    email,
    password: await bcrypt.hash("sapphire123", 12),
  });
}

const examples = [
  ["A misty cottage in Mahabaleshwar", "A warm hillside cottage overlooking the Sahyadri valleys, strawberry fields, and sunset viewpoints.", "Mahabaleshwar, Maharashtra", "Amazing views", "/images/mahabaleshwar.jpg", 8900, 4, 17.9307, 73.6477],
  ["A quiet cabin in the Himalayas", "A cedar hideaway above Manali with pine trails, mountain views, and cosy evenings beside the fire.", "Manali, Himachal Pradesh", "Cabins", "/images/manali.jpg", 6800, 4, 32.2396, 77.1887],
  ["A backwater house in Kerala", "A peaceful waterside stay surrounded by palms, with traditional interiors and slow boat rides at sunset.", "Alleppey, Kerala", "Amazing views", "/images/kerala.jpg", 9200, 6, 9.4981, 76.3388],
  ["A desert courtyard retreat", "Warm sandstone interiors, a sunlit courtyard, and a private terrace overlooking Jaipur's old streets.", "Jaipur, Rajasthan", "Desert", "/images/jaipur.jpg", 7800, 4, 26.9124, 75.7873],
  ["Oceanfront villa in Goa", "A breezy coastal villa near a quiet beach, with tropical gardens and a pool made for lazy afternoons.", "North Goa, Goa", "Beachfront", "/images/goa.jpg", 12500, 6, 15.5524, 73.7511],
  ["A treehouse in the Western Ghats", "A tucked-away treetop stay with a private deck, rainforest walks, and coffee plantations outside.", "Coorg, Karnataka", "Treehouses", "/images/coorg.jpg", 8500, 2, 12.3375, 75.8069],
  ["A lakeside haveli in Udaipur", "A restored heritage stay near Lake Pichola, with arched windows and evenings on a shared rooftop.", "Udaipur, Rajasthan", "Countryside", "/images/udaipur.jpg", 10500, 5, 24.5854, 73.7125],
  ["A modern loft in Mumbai", "A calm, design-led apartment in Bandra with a wraparound balcony and the city's best cafés nearby.", "Bandra, Mumbai", "Design", "/images/mumbai.jpg", 7200, 2, 19.0596, 72.8295],
  ["A riverside retreat in Rishikesh", "A thoughtfully styled room with warm natural textures, a quiet mountain atmosphere, and the Ganges nearby.", "Rishikesh, Uttarakhand", "Amazing views", "/images/rishikesh.jpg", 6400, 4, 30.0869, 78.2676],
];

await Listing.deleteMany({ host: host.id });

const roomPhotos = [
  "/images/rooms/room-1.jpg",
  "/images/rooms/room-3.jpg",
  "/images/rooms/room-5.jpg",
  "/images/rooms/room-7.jpg",
  "/images/rooms/room-8.jpg",
  "/images/rooms/room-10.jpg",
  "/images/rooms/room-12.jpg",
  "/images/rooms/room-13.jpg",
  "/images/rooms/room-14.jpg",
];

for (const [index, [title, description, location, category, locationImage, price, guests, lat, lng]] of examples.entries()) {
  const roomImage = roomPhotos[index];
  await Listing.updateOne(
    { title, host: host.id },
    {
      $setOnInsert: {
        title,
        description,
        location,
        country: "India",
        category,
        image: roomImage,
        images: [roomImage, locationImage],
        price,
        guests,
        bedrooms: Math.max(1, Math.floor(guests / 2)),
        beds: Math.max(1, Math.ceil(guests / 2)),
        baths: 1,
        amenities: ["Wifi", "Kitchen", "Free parking"],
        coordinates: { lat, lng },
        host: host.id,
      },
    },
    { upsert: true },
  );
}

console.log(`Seeded ${examples.length} sample stays. Demo host: ${email} / sapphire123`);
await mongoose.disconnect();
