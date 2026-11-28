#!/usr/bin/env node
const assert = require("assert");

const baseUrl = (process.env.SMOKE_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const password = process.env.SMOKE_PASSWORD || `Smoke-${Date.now()}-safe`;
const suffix = Date.now().toString(36);

async function api(method, path, cookie, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let payload = null;
  try { payload = await response.json(); } catch {}
  const setCookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  return { status: response.status, body: payload, cookie: setCookies[0]?.split(";")[0] || cookie };
}

function expectStatus(result, expected, label) {
  assert.strictEqual(result.status, expected, `${label}: expected ${expected}, got ${result.status} ${JSON.stringify(result.body)}`);
}

async function main() {
  const ownerA = await api("POST", "/api/auth/register", null, { name: "Smoke A", email: `smoke-a-${suffix}@example.com`, password });
  const ownerB = await api("POST", "/api/auth/register", null, { name: "Smoke B", email: `smoke-b-${suffix}@example.com`, password });
  expectStatus(ownerA, 201, "register tenant A owner"); expectStatus(ownerB, 201, "register tenant B owner");
  const orgA = await api("POST", "/api/organizations", ownerA.cookie, { name: `Smoke A ${suffix}` });
  const orgB = await api("POST", "/api/organizations", ownerB.cookie, { name: `Smoke B ${suffix}` });
  expectStatus(orgA, 201, "create tenant A"); expectStatus(orgB, 201, "create tenant B");

  const legacy = await api("POST", "/api/workspaces", ownerA.cookie, { name: `Smoke legacy ${suffix}` });
  const workspaceA = await api("POST", "/api/workspaces", ownerA.cookie, { name: `Smoke linked A ${suffix}` });
  const workspaceB = await api("POST", "/api/workspaces", ownerB.cookie, { name: `Smoke linked B ${suffix}` });
  expectStatus(legacy, 201, "create legacy workspace"); expectStatus(workspaceA, 201, "create workspace A"); expectStatus(workspaceB, 201, "create workspace B");
  expectStatus(await api("PUT", `/api/organizations/${orgA.body.organization._id}/workspaces/${workspaceA.body.workspace._id}`, ownerA.cookie), 200, "link workspace A");
  expectStatus(await api("PUT", `/api/organizations/${orgB.body.organization._id}/workspaces/${workspaceB.body.workspace._id}`, ownerB.cookie), 200, "link workspace B");

  expectStatus(await api("GET", `/api/organizations/${orgA.body.organization._id}`, ownerA.cookie), 200, "same-tenant organization read");
  expectStatus(await api("GET", `/api/organizations/${orgB.body.organization._id}`, ownerA.cookie), 404, "cross-tenant organization read");
  expectStatus(await api("GET", `/api/workspaces/${legacy.body.workspace._id}`, ownerA.cookie), 200, "legacy workspace read");
  expectStatus(await api("GET", `/api/workspaces/${workspaceB.body.workspace._id}`, ownerA.cookie), 404, "cross-tenant workspace read");
  expectStatus(await api("GET", `/api/organizations/${orgA.body.organization._id}/export`, ownerA.cookie), 200, "owner export read");
  console.log(JSON.stringify({ ok: true, baseUrl, tenants: 2, legacyWorkspace: true, note: "Smoke resources are intentionally retained for review." }, null, 2));
}

main().catch((error) => { console.error(error.stack || error.message); process.exitCode = 1; });
