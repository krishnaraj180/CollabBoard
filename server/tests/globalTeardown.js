const fs = require("fs");
const { MongoClient } = require("mongodb");
const { STATE_FILE, TEST_ROOT, productionDatabaseName } = require("./mongoTestConfig");

module.exports = async function globalTeardown() {
  const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : null;
  if (global.__COLLABBOARD_MONGOS__) {
    for (const mongo of global.__COLLABBOARD_MONGOS__) await mongo.stop().catch((error) => console.error(`Mongo teardown failed: ${error.message}`));
  }
  for (const instance of state?.instances || []) {
    if (!instance.pid) continue;
    try {
      process.kill(instance.pid, 0);
      require("child_process").execFileSync("powershell.exe", ["-NoProfile", "-Command", `Stop-Process -Id ${instance.pid} -Force -ErrorAction SilentlyContinue`]);
    } catch {
      // The process already exited during normal MongoMemoryServer teardown.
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
