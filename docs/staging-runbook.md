# Staging rollout runbook

This runbook is for the backend tenant-safety rollout. It assumes the GitHub Actions `staging` environment has a working deploy hook and that staging exposes the API at `SMOKE_BASE_URL`.

## Go/no-go checklist

Before deploy:

- Confirm the pull request is green: server lint, `test:ci`, `test:tenant-modes`, seeded tenant consistency, client lint, and client build.
- Confirm `TENANT_ENFORCEMENT=log` is selected in staging and the previous log summary is archived.
- Confirm MongoDB backups are current and a restore has been rehearsed into a separate database.
- Confirm the staging and production database names are different.
- Set `SMOKE_DATABASE_NAME` to the staging database name. The smoke script refuses
  to run when the name is missing or matches `production`, `prod`,
  `collabboard-production`, or `collabboard_prod`.
- Confirm production environment approval rules and deploy credentials are unchanged.

After staging deploy:

- Check `GET /health` returns `{ "ok": true }`.
- Check `GET /ready` returns HTTP 200 and `{ "ok": true }`.
- Run the smoke test against staging:

```powershell
$env:SMOKE_BASE_URL = "https://staging.example.com"
$env:SMOKE_MONGODB_URI = "<staging MongoDB URI>"
$env:SMOKE_DATABASE_NAME = "collabboard-staging"
node server/src/scripts/smokeTenantSafety.js
```

The smoke test creates uniquely named seeded records for two organizations, a
shared member, and one legacy workspace. It leaves those records for review and
removes only its temporary upload file. Do not point it at a production database.

- Collect the `TENANT_ENFORCEMENT=log` output and summarize it:

```powershell
Get-Content .\staging-tenant.log | node server/src/scripts/summarizeTenantEnforcementLog.js
```

- Go only when smoke tests pass, `/ready` is healthy, no unexpected top differing routes remain, and error rate/latency are within the prior staging baseline.
- Do not promote when cross-tenant reads are not 404, legacy workspace access is broken, or any data-changing smoke case is unexpectedly permitted.

## Rollback

For an application rollback, set tenant enforcement to `off` and restart the
staging service, then rerun the health checks and smoke test:

```powershell
$env:TENANT_ENFORCEMENT = "off"
Restart-Service CollabBoard-Staging
```

If the service is managed by a deployment platform, apply the equivalent
environment update and restart command there. Revert the bad release commit
through the normal protected pipeline only after the staging rollback is healthy:

```powershell
git revert --no-edit <bad-release-commit>
git push origin main
```

The staging deploy runs automatically. Production remains gated by the protected `production` environment approval. Do not restore or overwrite the production database as an application rollback; use the separate-database restore runbook if data recovery is required.
