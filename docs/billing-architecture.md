# Billing architecture

CollabBoard keeps subscription entitlements in the existing organization-scoped `Subscription` model. Phase 3 adds a provider-neutral billing layer and a Razorpay adapter that is disabled by default.

## Safety boundaries

- Plan, interval, currency and amount are resolved on the server from the versioned plan catalog.
- Checkout sessions are scoped to an organization and require an organization owner or administrator.
- `Idempotency-Key` prevents repeated checkout attempts from creating a second provider subscription for the same request.
- Checkout signatures are verified with the Razorpay subscription reference stored on the server.
- Webhook signatures are verified against the raw request body using the separate webhook secret.
- A paid plan is activated only after the verified payment is captured and the provider subscription state is fetched and accepted.
- Webhook event IDs and provider payment IDs are unique, making duplicate deliveries safe.

## Configuration

Billing remains disabled unless `BILLING_ENABLED=true`. Required variables are listed in `server/.env.example`:

```env
BILLING_ENABLED=false
BILLING_PROVIDER=razorpay
RAZORPAY_MODE=test
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

Never commit actual credentials. Test and live provider mappings are stored separately by `providerMode`. Synchronize approved Test Mode mappings with:

```powershell
cd server
npm run billing:sync-plans -- --dry-run
npm run billing:sync-plans
```

Live synchronization requires `RAZORPAY_MODE=live`, production mode, and an explicit `CONFIRM_LIVE_BILLING=true` environment variable.

## API surface

Organization administrators use:

- `GET/PATCH /api/organizations/:organizationId/billing/profile`
- `POST /api/organizations/:organizationId/billing/checkout`
- `POST /api/organizations/:organizationId/billing/verify`
- `POST /api/organizations/:organizationId/billing/cancel`
- `GET /api/organizations/:organizationId/billing/payments`
- `GET /api/organizations/:organizationId/billing/invoices`

Razorpay sends signed events to `POST /api/billing/webhooks/razorpay`. This endpoint does not use a customer cookie; its authentication is the verified Razorpay signature and event ID.

## Current limitations

Invoice generation, refund execution, automated renewal reconciliation and grace-period jobs are represented by persistence models and lifecycle hooks but are not enabled as autonomous payment operations yet. No live payment credentials or live charges are used by the application.
