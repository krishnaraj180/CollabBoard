"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../../../src/api";

export default function PlatformOrganizationsPage() {
  const [rows, setRows] = useState([]); const [search, setSearch] = useState(""); const [error, setError] = useState("");
  const load = useCallback(async () => { try { const result = await api(`/api/platform/organizations?limit=50&search=${encodeURIComponent(search)}`); setRows(result.organizations || []); } catch (err) { setError(err.message); } }, [search]);
  useEffect(() => { load(); }, [load]);
  return <main className="platform-admin-page"><div className="platform-admin-shell"><header className="platform-admin-header"><div><p className="eyebrow">PLATFORM ADMIN</p><h1>Organizations</h1></div><a className="btn" href="/platform-admin">Back to overview</a></header>{error && <div className="alert error">{error}</div>}<div className="platform-search"><input placeholder="Search organization name or slug" value={search} onChange={(e) => setSearch(e.target.value)} /><button className="btn primary" onClick={load}>Search</button></div><section className="box platform-section"><div className="platform-org-table">{rows.map((org) => <div className="platform-org-row" key={org._id}><div><strong>{org.name}</strong><span>{org.slug || "No slug"} · created {new Date(org.createdAt).toLocaleDateString()}</span></div><span className={`status-pill ${org.status}`}>{org.status}</span><span>{org.subscription?.planKey || "free"}</span><span>{org.workspaceCount} workspaces · {org.activeSeats} seats</span></div>)}{!rows.length && <p className="muted">No organizations match this search.</p>}</div></section></div></main>;
}
