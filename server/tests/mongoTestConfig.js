const os = require("os");
const path = require("path");

const MONGO_VERSION = "7.0.24";
// Keep transient database files on the workspace drive when configured. This
// avoids Windows temp-volume exhaustion while keeping the test database isolated.
const TEST_ROOT = path.resolve(process.env.COLLABBOARD_TEST_ROOT || path.join(__dirname, "..", ".test-mongodb"));
const DOWNLOAD_DIR = process.env.MONGOMS_DOWNLOAD_DIR || path.join(os.tmpdir(), "collabboard-mongodb-memory-server", MONGO_VERSION);
const STATE_FILE = path.join(os.tmpdir(), `collabboard-mongodb-memory-server-${process.pid}.json`);
const STARTUP_TIMEOUT_MS = 60_000;

function workerMongoUri(baseUri, workerId = process.env.JEST_WORKER_ID || "1", runId = process.env.COLLABBOARD_TEST_RUN_ID || "run") {
  const parsed = new URL(baseUri);
  parsed.pathname = `/${workerDatabaseName(workerId, runId)}`;
  return parsed.toString().replace(/\/$/, "");
}

function workerDatabaseName(workerId = process.env.JEST_WORKER_ID || "1", runId = process.env.COLLABBOARD_TEST_RUN_ID || "run") {
  return `collabboard-test-${runId}-worker-${workerId}`;
}

function productionDatabaseName(uri) {
  const pathname = new URL(uri).pathname.replace(/^\//, "").toLowerCase();
  return new Set(["production", "prod", "collabboard-production", "collabboard_prod"]).has(pathname);
}

module.exports = { MONGO_VERSION, TEST_ROOT, DOWNLOAD_DIR, STATE_FILE, STARTUP_TIMEOUT_MS, workerDatabaseName, workerMongoUri, productionDatabaseName };
