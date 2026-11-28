"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useAuth } from "./AuthContext";

const OrganizationContext = createContext(null);
const STORAGE_PREFIX = "cb_active_organization:";
function storageKey(userId) { return `${STORAGE_PREFIX}${userId}`; }
function readActiveId(userId) {
  if (!userId || typeof window === "undefined") return null;
  try { return window.localStorage.getItem(storageKey(userId)); } catch { return null; }
}

export function OrganizationProvider({ children }) {
  const { user } = useAuth();
  const userId = user?._id || user?.id;
  const [organizations, setOrganizations] = useState([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reloadOrganizations = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const data = await api("/api/organizations");
      const next = data.organizations || [];
      setOrganizations(next);
      setActiveOrganizationId((current) => {
        const stored = readActiveId(userId);
        const candidate = current || stored;
        const resolved = next.some((organization) => String(organization._id) === String(candidate)) ? candidate : next[0]?._id || null;
        try {
          if (resolved) window.localStorage.setItem(storageKey(userId), String(resolved));
          else window.localStorage.removeItem(storageKey(userId));
        } catch { /* persistence is best effort */ }
        return resolved;
      });
      setError("");
    } catch (requestError) { setError(requestError.message || "Unable to load organizations."); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setOrganizations([]); setActiveOrganizationId(null); return;
    }
    setActiveOrganizationId(readActiveId(userId));
    reloadOrganizations();
  }, [userId, reloadOrganizations]);

  const setActiveOrganization = useCallback((organizationId) => {
    const next = organizationId ? String(organizationId) : null;
    if (next && !organizations.some((organization) => String(organization._id) === next)) return;
    setActiveOrganizationId(next);
    try {
      if (next) window.localStorage.setItem(storageKey(userId), next);
      else window.localStorage.removeItem(storageKey(userId));
    } catch { /* persistence is best effort */ }
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("collabboard:organization-changed", { detail: { organizationId: next } }));
  }, [organizations, userId]);

  const value = useMemo(() => ({
    organizations,
    activeOrganizationId,
    activeOrganization: organizations.find((organization) => String(organization._id) === String(activeOrganizationId)) || null,
    loading,
    error,
    setActiveOrganization,
    reloadOrganizations,
  }), [organizations, activeOrganizationId, loading, error, setActiveOrganization, reloadOrganizations]);
  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useOrganization() { return useContext(OrganizationContext); }
