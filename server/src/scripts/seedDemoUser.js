const mongoose = require("mongoose");
const User = require("../models/User");
const { connectDb, disconnectDb } = require("../config/db");

const DEMO_EMAIL = "demo@collabboard.local";
const DEMO_PASSWORD = "Demo@12345";

async function seedDemoUser() {
  const existing = await User.findOne({ email: DEMO_EMAIL });
  if (existing) return { created: false, email: DEMO_EMAIL };

  await User.create({
    name: "Demo User",
    email: DEMO_EMAIL,
    passwordHash: await User.hashPassword(DEMO_PASSWORD),
    avatarColor: "#2563eb",
    emailVerifiedAt: new Date(),
  });
  return { created: true, email: DEMO_EMAIL };
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo user seed is disabled in production.");
  }
  await connectDb();
  console.log(JSON.stringify({ ...await seedDemoUser(), password: DEMO_PASSWORD }, null, 2));
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(`Demo user seed failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { seedDemoUser, DEMO_EMAIL, DEMO_PASSWORD };
