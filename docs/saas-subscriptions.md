# CollabBoard Phase 2 — Subscription Architecture & Plan Enforcement

## Overview
CollabBoard implements organization-scoped subscriptions with centralized plan definitions, entitlement resolution, resource usage tracking, trial management, and plan-change previews.

## Plan Catalog
- **Free**: 5 seats, 2 workspaces, 3 projects, 500 MB storage (₹0/mo)
- **Pro**: 20 seats, 10 workspaces, 25 projects, 10 GB storage (₹999/mo)
- **Business**: 75 seats, 50 workspaces, Unlimited projects, 50 GB storage (₹2999/mo)
- **Enterprise**: Custom limits

## API Endpoints
- `GET /api/plans` — Public plan catalog
- `GET /api/plans/:planKey` — Single public plan
- `GET /api/organizations/:organizationId/subscription` — Current subscription & usage
- `GET /api/organizations/:organizationId/entitlements` — Resolved features & limits
- `GET /api/organizations/:organizationId/usage` — Resource usage breakdown
- `POST /api/organizations/:organizationId/subscription/trial` — Activate 14-day Pro trial (Admin)
- `POST /api/organizations/:organizationId/subscription/change-preview` — Upgrade/downgrade impact preview (Admin)
- `POST /api/organizations/:organizationId/subscription/change-request` — Record pending plan change (Admin)
- `GET /api/organizations/:organizationId/subscription/history` — Subscription audit history (Admin)
- `POST /api/organizations/:organizationId/usage/reconcile` — Reconcile usage counters (Admin)

## Environment Variables
- `SAAS_ENFORCEMENT_MODE`: `disabled` | `observe` | `enforce` (default: `enforce`)
- `SAAS_TRIAL_DURATION_DAYS`: Trial duration in days (default: `14`)

## Migration
Run dry-run first:
```bash
node src/scripts/migrateSubscriptions.js --dry-run
node src/scripts/migrateSubscriptions.js
```
