"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../../src/api";

export default function PlatformAdminLogin() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await api("/api/platform/auth/login", { method: "POST", body: form }); router.replace("/platform-admin"); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <main className="platform-login-page"><form className="platform-login-card" onSubmit={submit}>
    <p className="eyebrow">COLLABBOARD PLATFORM</p><h1>Administrator sign in</h1>
    <p className="muted">This portal is restricted to provisioned platform administrators.</p>
    {error && <div className="alert error">{error}</div>}
    <label className="field"><span>Email</span><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="username" required /></label>
    <label className="field"><span>Password</span><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" required /></label>
    <button className="btn primary" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button>
  </form></main>;
}
