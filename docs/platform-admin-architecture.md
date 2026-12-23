# Platform administration (Phase 4 foundation)

CollabBoard platform administration uses a separate `PlatformAdministrator` authorization record and a separate `cb_platform_token` cookie. Organization memberships do not grant platform access.

## Local bootstrap

1. Create the administrator identity through the normal customer registration flow.
2. Set `PLATFORM_ADMIN_ENABLED=true` only in the local or staging server environment.
3. Set `PLATFORM_ADMIN_EMAIL` for one command invocation.
4. Run `npm run platform:bootstrap-admin` from `server`.
5. Open `/platform-admin/login` and sign in with the existing identity credentials.

The bootstrap command refuses to create a duplicate authorization record. It does not create a default password, run at server startup, or log credentials. MFA enrollment is a remaining Phase 4 security item; privileged production access must remain disabled until a maintained TOTP/WebAuthn flow is added.

## Current endpoints

- `POST /api/platform/auth/login` — provisioned platform administrator credentials only.
- `POST /api/platform/auth/logout` — revokes the current platform session cookie.
- `GET /api/platform/auth/me` — current platform identity and permissions.
- `GET /api/platform/overview` — actual organization, subscription, payment, usage and webhook metrics.
- `GET /api/platform/organizations?page=&limit=&search=&status=` — server-side paginated organization metadata.
- `GET /api/platform/organizations/:organizationId` — restricted organization operational summary.
- `GET /api/platform/audit?page=&limit=` — platform audit events for permitted roles.

All platform endpoints require the platform cookie and a permission from `server/src/constants/platformAdmin.js`. Customer cookies alone are rejected.

## Security limitations in this increment

Refund execution, organization suspension/re-activation, administrator management, feature flags, exports and real MFA enrollment are not claimed as complete. These require step-up authentication and domain-specific workflows before production enablement.
