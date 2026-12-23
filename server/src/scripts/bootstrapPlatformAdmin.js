const { connectDb, disconnectDb } = require("../config/db");
const User = require("../models/User");
const PlatformAdministrator = require("../models/PlatformAdministrator");
const { PLATFORM_ROLES } = require("../constants/platformAdmin");

async function main() {
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error("Set PLATFORM_ADMIN_EMAIL explicitly. No administrator identity is created automatically.");
  await connectDb();
  const user = await User.findOne({ email });
  if (!user) throw new Error(`No CollabBoard user exists with email ${email}. Register the user through the normal customer flow first.`);
  const existing = await PlatformAdministrator.findOne({ userId: user._id });
  if (existing) throw new Error("This user already has a platform authorization record; use a reviewed administrative change workflow.");
  await PlatformAdministrator.create({ userId: user._id, role: PLATFORM_ROLES.SUPER_ADMIN, mfaRequired: true, createdBy: user._id });
  console.log(`Platform super administrator bootstrapped for ${email}. MFA enrollment is required before production use.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(disconnectDb);
