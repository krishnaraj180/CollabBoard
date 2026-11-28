# Staging rollout runbook

This runbook is for the backend tenant-safety rollout. It assumes the GitHub Actions `staging` environment has a working deploy hook and that staging exposes the API at `SMOKE_BASE_URL`.

## Go/no-go checklist

Before deploy:

- Confirm the pull request is green: server lint, `test:ci`, `test:tenant-modes`, seeded tenant consistency, client lint, and client build.
- Confirm `TENANT_ENFORCEMENT=log` is selected in staging and the previous log summary is archived.
- Confirm MongoDB backups are current and a restore has been rehearsed into a separate database.
- Confirm the staging and production database names are different.
- Confirm production environment approval rules and deploy credentials are unchanged.

After staging deploy:

- Check `GET /health` returns `{ "ok": true }`.
- Check `GET /ready` returns HTTP 200 and `{ "ok": true }`.
- Run the smoke test against staging:

```powershell
$env:SMOKE_BASE_URL = "https://staging.example.com"
node server/src/scripts/smokeTenantSafety.js
```

- Collect the `TENANT_ENFORCEMENT=log` output and summarize it:

```powershell
Get-Content .\staging-tenant.log | node server/src/scripts/summarizeTenantEnforcementLog.js
```

- Go only when smoke tests pass, `/ready` is healthy, no unexpected top differing routes remain, and error rate/latency are within the prior staging baseline.
- Do not promote when cross-tenant reads are not 404, legacy workspace access is broken, or any data-changing smoke case is unexpectedly permitted.

## Rollback

Revert the bad release commit and push it through the normal protected pipeline:

```powershell
git revert --no-edit <bad-release-commit>
git push origin main
```

The staging deploy runs automatically. Production remains gated by the protected `production` environment approval. Do not restore or overwrite the production database as an application rollback; use the separate-database restore runbook if data recovery is required.
