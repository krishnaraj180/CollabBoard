#!/usr/bin/env node
const fs = require("fs");

function readInput() {
  const files = process.argv.slice(2).filter((value) => value !== "-");
  if (files.length) return files.flatMap((file) => fs.readFileSync(file, "utf8").split(/\r?\n/));
  return fs.readFileSync(0, "utf8").split(/\r?\n/);
}

function increment(map, key) { map[key] = (map[key] || 0) + 1; }

function summarize(lines) {
  const byRoute = {};
  const byOutcome = {};
  const differences = {};
  let records = 0;
  for (const line of lines) {
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    if (!record.route || !record.oldOutcome || !record.newOutcome) continue;
    records += 1;
    const route = String(record.route);
    byRoute[route] ||= { total: 0, differences: 0, outcomes: {} };
    byRoute[route].total += 1;
    const outcome = `${record.oldOutcome}->${record.newOutcome}`;
    increment(byRoute[route].outcomes, outcome);
    increment(byOutcome, outcome);
    if (record.oldOutcome !== record.newOutcome) {
      byRoute[route].differences += 1;
      increment(differences, `${route}|${outcome}`);
    }
  }
  const topDifferingRoutes = Object.entries(byRoute)
    .filter(([, value]) => value.differences)
    .sort((a, b) => b[1].differences - a[1].differences || a[0].localeCompare(b[0]))
    .map(([route, value]) => ({ route, differences: value.differences, total: value.total, outcomes: value.outcomes }));
  return {
    records,
    differingRecords: Object.values(differences).reduce((sum, count) => sum + count, 0),
    byOutcome,
    topDifferingRoutes,
    byRoute: Object.fromEntries(Object.entries(byRoute).sort((a, b) =>
      b[1].differences - a[1].differences || b[1].total - a[1].total || a[0].localeCompare(b[0]))),
  };
}

if (require.main === module) console.log(JSON.stringify(summarize(readInput()), null, 2));
module.exports = { summarize };
