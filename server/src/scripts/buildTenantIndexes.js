const { connectDb, disconnectDb } = require("../config/db");
const Channel = require("../models/Channel");
const Message = require("../models/Message");
const Activity = require("../models/Activity");
const Notification = require("../models/Notification");
const AuditLog = require("../models/AuditLog");

async function main() {
  await connectDb();
  // Assumes MongoDB 7.x (the CI/test baseline is 7.0.24); run this script during deployment with autoIndex disabled.
  for (const model of [Channel, Message, Activity, Notification, AuditLog]) {
    await model.createIndexes();
    console.log(`${model.modelName}: indexes ensured`);
  }
}

main()
  .catch((error) => {
    console.error("Tenant index build failed:", error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
