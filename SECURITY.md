# Security Policy

## Supported versions

Nutrito is a self-hosted app without versioned releases yet. Security fixes land on `main`;
please deploy from the latest `main`.

## Reporting a vulnerability

**Please do not open a public issue.** Use GitHub's private reporting instead:
**Security → Report a vulnerability** (GitHub Security Advisories) on this repository.

Include what you found, how to reproduce it, and the impact you expect. You will get an answer
as soon as possible; fixes are developed privately and disclosed together with the fix.

## Security design in short

Nutrition and weight logs are personal health data, so the defaults are conservative.

- **Passwords:** PBKDF2-SHA256 with a random salt per account. Workers' WebCrypto caps PBKDF2 at
  100 000 iterations, so that is what is used; the iteration count is stored with each hash and
  can be raised later. Use a long, unique passphrase.
- **Sessions:** a signed cookie (HMAC-SHA256) that is `HttpOnly` and `SameSite=Lax` (and `Secure` on HTTPS),
  valid for 30 days. The signing key is generated on first use and stored in the database, or you provide
  your own as the `SESSION_SECRET` secret. Changing it signs everyone out.
- **API tokens:** personal tokens (`ntr_…`) for scripts, shown once and stored only as a hash. A token
  acts as its owner but cannot manage invites, tokens or the password. Revoke them in *Household & Account*.
- **CSRF:** writes authenticated by cookie must come from the app's own origin (`Origin` /
  `Sec-Fetch-Site` are checked) and must be `application/json`. Bearer tokens are not affected.
- **Browser hardening:** a restrictive `Content-Security-Policy` on the app (limiting scripts/connect to `'self'`, `'wasm-unsafe-eval'` for the barcode decoder, and the Open Food Facts API), `X-Frame-Options: DENY`, `nosniff`, a restrictive `Referrer-Policy` and `Permissions-Policy`.
- **Access mode:** with Cloudflare Access configured, the Worker verifies the Access JWT on every request
  (signature, audience, issuer, expiry).
- **Privacy:** no analytics, no telemetry, no third-party scripts. Your data stays in your own D1 database.
- **Invites:** single-use, expire after 7 days; only the owner can create them. Sign-ups are otherwise closed.
- **Shared catalog:** the product catalog is shared by everyone in a household. Any member can edit or
  delete items. Diary entries, meals, goals and weights are private to each account.

## Recommendations for public URLs

The Worker does not rate-limit sign-in attempts. If your instance is reachable from the internet:

1. Add a **Cloudflare rate-limiting rule** for `/api/auth/*` (for example 10 requests per minute per IP).
2. Use a long, unique password and keep the owner invite links private.
3. Or put the whole app behind **Cloudflare Access** (see [docs/DEPLOY.md](docs/DEPLOY.md)).
4. Never set `AUTH_DISABLED=true` on a public deployment.
