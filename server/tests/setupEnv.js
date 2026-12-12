const fs = require("fs");
const { STATE_FILE } = require("./mongoTestConfig");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-do-not-use";
process.env.CLIENT_ORIGIN = "http://localhost:5173";
const state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
const workerId = Number(process.env.JEST_WORKER_ID || 1);
const instance = state.instances[Math.min(workerId, state.instances.length) - 1] || state.instances[0];
process.env.MONGODB_URI = instance.uri;
process.env.COLLABBOARD_TEST_DB_PATH = instance.dbPath || "";
