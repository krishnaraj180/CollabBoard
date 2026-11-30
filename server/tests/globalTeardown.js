const fs = require("fs");
const { MongoClient } = require("mongodb");
const { STATE_FILE, TEST_ROOT, productionDatabaseName } = require("./mongoTestConfig");
const { execFileSync } = require("child_process");

function killProcess(pid) {
  if (process.platform === "win32") {
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  process.kill(pid, "SIGTERM");
}

async function boundedStop(mongo, pid) {
  let timer;
  try {
    await Promise.race([
      mongo.stop(),
      new Promise((resolve) => { timer = setTimeout(resolve, 10_000); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  if (pid) {
    try {
      process.kill(pid, 0);
      killProcess(pid);
    } catch {
      // The process exited during normal teardown.
    }
  }
}

module.exports = async function globalTeardown() {
  const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : null;
  if (global.__COLLABBOARD_MONGOS__) {
    for (const [index, mongo] of global.__COLLABBOARD_MONGOS__.entries()) {
      await boundedStop(mongo, state?.instances?.[index]?.pid);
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
