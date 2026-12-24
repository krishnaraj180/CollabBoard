const fs = require("fs");
const net = require("net");
const path = require("path");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { MongoBinary } = require("mongodb-memory-server-core");
const { MONGO_VERSION, TEST_ROOT, DOWNLOAD_DIR, STATE_FILE, STARTUP_TIMEOUT_MS, workerDatabaseName, workerMongoUri, productionDatabaseName } = require("./mongoTestConfig");

function workerCount() {
  const explicit = process.argv.find((arg) => arg.startsWith("--maxWorkers="))?.split("=")[1];
  const value = Number(explicit || process.env.COLLABBOARD_TEST_WORKERS || 1);
  return Number.isInteger(value) && value > 0 ? value : 1;
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function withTimeout(promise, label, timeoutMs = STARTUP_TIMEOUT_MS) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} exceeded ${timeoutMs}ms`)), timeoutMs); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function printMongoLogs(root) {
  const logs = [];
  if (!fs.existsSync(root)) return logs;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const candidate = path.join(root, entry.name, "mongod.log");
    if (fs.existsSync(candidate)) logs.push(`--- ${candidate} ---\n${fs.readFileSync(candidate, "utf8")}`);
  }
  return logs;
}

module.exports = async function globalSetup() {
  process.env.MONGOMS_DOWNLOAD_DIR = DOWNLOAD_DIR;
  process.env.MONGOMS_VERSION = MONGO_VERSION;
  fs.mkdirSync(TEST_ROOT, { recursive: true });
  const runId = `${process.pid}-${Date.now()}`;
  process.env.COLLABBOARD_TEST_RUN_ID = runId;
  const instances = [];
  try {
    await withTimeout(MongoBinary.getPath({ version: MONGO_VERSION, downloadDir: DOWNLOAD_DIR }), "MongoDB binary download", 300000);
    for (let index = 1; index <= workerCount(); index += 1) {
      const dbPath = path.join(TEST_ROOT, runId, `worker-${index}`);
      fs.mkdirSync(dbPath, { recursive: true });
      const port = await freePort();
      const mongo = await withTimeout(MongoMemoryReplSet.create({
        binary: { version: MONGO_VERSION, downloadDir: DOWNLOAD_DIR },
        replSet: { count: 1 },
        instanceOpts: [{ port, dbPath, dbName: workerDatabaseName(index, runId), launchTimeout: STARTUP_TIMEOUT_MS }],
      }), `MongoDB worker ${index} startup`);
      instances.push({ mongo, uri: mongo.getUri(), dbPath, port, workerId: index, pid: mongo.servers?.[0]?.instanceInfo?.instance?.mongodProcess?.pid || null });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify({ mode: "memory", version: MONGO_VERSION, runId, instances: instances.map(({ uri, dbPath, port, workerId, pid }) => ({ uri, dbPath, port, workerId, pid })) }, null, 2));
    global.__COLLABBOARD_MONGOS__ = instances.map(({ mongo }) => mongo);
  } catch (error) {
    for (const { mongo } of instances) await mongo.stop().catch(() => {});
    const logs = await printMongoLogs(path.join(TEST_ROOT, runId));
    console.error(`MongoMemoryServer startup failed for MongoDB ${MONGO_VERSION} on ${process.platform}/${process.arch}: ${error.message}`);
    if (logs.length) console.error(logs.join("\n"));
    const fallback = process.env.COLLABBOARD_TEST_MONGODB_URI;
    if (!fallback) throw error;
    if (productionDatabaseName(fallback)) throw new Error("Refusing to run tests against a production database name");
    const fallbackInstances = Array.from({ length: workerCount() }, (_, index) => ({ uri: workerMongoUri(fallback, index + 1, runId), dbPath: null, port: null, workerId: index + 1, pid: null }));
    fs.writeFileSync(STATE_FILE, JSON.stringify({ mode: "fallback", version: MONGO_VERSION, runId, instances: fallbackInstances }, null, 2));
    global.__COLLABBOARD_MONGOS__ = [];
  }
};
