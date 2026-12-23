"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../src/api";

function number(value) { return Number(value || 0).toLocaleString("en-IN"); }
function money(value) { return `INR ${(Number(value || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`; }

export default function PlatformAdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState(null); const [organizations, setOrganizations] = useState([]); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([api("/api/platform/auth/me"), api("/api/platform/overview"), api("/api/platform/organizations?limit=8")])
      .then(([, overview, orgs]) => { setData(overview.metrics); setOrganizations(orgs.organizations || []); })
      .catch((err) => { setError(err.message); if (err.status === 401 || err.status === 403) router.replace("/platform-admin/login"); })
      .finally(() => setLoading(false));
  }, [router]);
  async function logout() { await api("/api/platform/auth/logout", { method: "POST" }).catch(() => {}); router.replace("/platform-admin/login"); }
  if (loading) return <main className="platform-admin-page"><div className="platform-admin-shell">Loading platform dashboard…</div></main>;
  if (error) return <main className="platform-admin-page"><div className="platform-admin-shell"><div className="alert error">{error}</div></div></main>;
  const cards = [["Organizations", number(data.totalOrganizations)], ["Active organizations", number(data.activeOrganizations)], ["Paid organizations", number(data.paidOrganizations)], ["MRR", money(data.mrrMinor)], ["Collected revenue", money(data.verifiedCollectedRevenueMinor)], ["Active users · 30d", number(data.activeUsers30d)], ["Failed payments", number(data.failedPayments)], ["Pending refunds", number(data.pendingRefundRequests)]];
  return <main className="platform-admin-page"><div className="platform-admin-shell">
    <header className="platform-admin-header"><div><p className="eyebrow">COLLABBOARD PLATFORM</p><h1>Overview</h1><p className="muted">Verified operational and billing metrics only.</p></div><button className="btn" onClick={logout}>Sign out</button></header>
    <section className="platform-kpi-grid">{cards.map(([label, value]) => <article className="platform-kpi" key={label}><span>{label}</span><strong>{value}</strong></article>)}</section>
    <section className="box platform-section"><div className="platform-section-heading"><div><h2>Customer organizations</h2><p className="muted">Operational metadata; private project content is not exposed.</p></div><button className="btn" onClick={() => router.push("/platform-admin/organizations")}>View all</button></div>
      <div className="platform-org-table">{organizations.map((org) => <div className="platform-org-row" key={org._id}><div><strong>{org.name}</strong><span>{org.slug || "No slug"} · {org.ownerId?.email || "No owner"}</span></div><span className={`status-pill ${org.status}`}>{org.status}</span><span>{org.subscription?.planKey || "free"}</span><span>{number(org.activeSeats)} seats</span></div>)}{!organizations.length && <p className="muted">No organizations found.</p>}</div>
    </section>
    <section className="platform-mini-grid"><article className="box"><h2>Trials</h2><strong className="platform-big-number">{number(data.trialOrganizations)}</strong><p className="muted">Current trial subscriptions</p></article><article className="box"><h2>Storage consumption</h2><strong className="platform-big-number">{number(Math.round((data.storageBytes || 0) / (1024 ** 3) * 10) / 10)} GB</strong><p className="muted">From recorded organization usage</p></article><article className="box"><h2>Operational alerts</h2><strong className="platform-big-number">{number(data.failedWebhooks)}</strong><p className="muted">Failed webhook events requiring review</p></article></section>
  </div></main>;
}
