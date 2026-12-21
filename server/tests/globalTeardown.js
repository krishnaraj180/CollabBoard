const fs = require("fs");
const { MongoClient } = require("mongodb");
const { STATE_FILE, TEST_ROOT, productionDatabaseName } = require("./mongoTestConfig");
const { execFileSync } = require("child_process");

function killProcess(pid) {
  if (process.platform === "win32") {
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", timeout: 5_000 });
    return;
  }
  process.kill(pid, "SIGTERM");
}

async function stopMongoProcess(mongo, pid) {
  const mongoPid = pid || mongo?.servers?.[0]?.instanceInfo?.instance?.mongodProcess?.pid || null;
  let timedOut = false;
  let stopError = null;
  let timer;
  if (mongo) {
    try {
      await Promise.race([
        mongo.stop(),
        new Promise((resolve) => {
          timer = setTimeout(() => {
            timedOut = true;
            resolve();
          }, 10_000);
        }),
      ]);
    } catch (error) {
      stopError = error;
    } finally {
      clearTimeout(timer);
    }
  }

  if (mongoPid && (!mongo || timedOut || stopError)) {
    try {
      process.kill(mongoPid, 0);
      killProcess(mongoPid);
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  }

  if (timedOut) throw new Error(`MongoDB process ${mongoPid} did not stop gracefully within 10000ms`);
  if (stopError) throw stopError;
}

module.exports = async function globalTeardown() {
  const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : null;
  const mongos = global.__COLLABBOARD_MONGOS__ || [];
  for (const [index, instance] of (state?.instances || []).entries()) {
    const mongo = mongos[index] || null;
    if (mongo || instance.pid) {
      await stopMongoProcess(mongo, instance.pid);
    }
  }
  if (state?.mode === "fallback") {
    for (const instance of state.instances) {
      if (productionDatabaseName(instance.uri)) throw new Error("Refusing to clean a production database name");
      const client = new MongoClient(instance.uri);
      await client.connect();
      await client.db().dropDatabase();
      await client.close();
    }
  }
  if (state?.runId) fs.rmSync(require("path").join(TEST_ROOT, state.runId), { recursive: true, force: true });
  try {
    fs.unlinkSync(STATE_FILE);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
};
