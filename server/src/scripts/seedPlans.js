const mongoose = require("mongoose");
const Plan = require("../models/Plan");
const { PLAN_DEFINITIONS } = require("../config/plans");
const { connectDb, disconnectDb } = require("../config/db");

async function seedPlans() {
  for (const definition of PLAN_DEFINITIONS) {
    await Plan.updateOne(
      { key: definition.key, version: definition.version || 1 },
      { $set: definition },
      { upsert: true }
    );
  }
  return PLAN_DEFINITIONS.map(({ key, version, name }) => ({ key, version, name }));
}

async function main() {
  await connectDb();
  console.log(JSON.stringify({ seeded: await seedPlans() }, null, 2));
  await disconnectDb();
}

if (require.main === module) {
  main().catch(async (error) => {
    console.error(`Plan seed failed: ${error.message}`);
    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
  });
}

module.exports = { seedPlans };
