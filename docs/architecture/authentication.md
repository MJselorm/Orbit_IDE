# Desktop Authentication Architecture

## Current implementation

Orbit uses a self-managed Better Auth service hosted by the `orbitauth` Neon Function. The service stores users, sessions, and email-verification records in the isolated `orbit_auth` PostgreSQL schema. Email/password registration requires a six-digit verification code sent through the configured SMTP server. Sign-in is email-only; social providers are not configured.

This is intentionally a fresh account store. Existing Neon Managed Auth users and the `neon_auth` schema are left intact, but are no longer used by Orbit. Existing users must register again. No schema migration or Function deployment is performed automatically by the desktop app.

## Electron and renderer boundary

- The Better Auth client and session cookie stay in Electron's main process. A narrow IPC bridge accepts email credentials and exposes sanitized user data; it never sends session tokens or cookies to the renderer.
- The Electron integration persists session data in its `conf` store and encrypts sensitive values with Electron `safeStorage`.
- The renderer stays sandboxed with Node integration disabled and context isolation enabled. The preload bundles `@better-auth/electron/preload` to support Electron's sandboxed preload restrictions.
- Email registration, sign-in, and verification are sent through the narrow preload IPC bridge; session tokens and cookies are not exposed to the renderer.
- The editor remains available to signed-out users. Code execution, terminal creation, debugging, and practical evaluation/submission require a valid session, checked in both the renderer and Electron main process.
- `BETTER_AUTH_URL` is a main-process setting in the repository-root `.env`, formatted as the deployed Function invocation URL plus `/api/auth`. The Electron app removes Function-only credentials from its process environment before launching child processes.
- The Function derives its public base URL from Neon's `functionBaseUrl("orbitauth")`, uses the injected pooled `DATABASE_URL`, and requires the Better Auth secret and SMTP settings declared in `neon.ts`.

## Provisioning and environment setup

1. Ensure the repository is linked to the intended Neon branch and run `neon env pull` to populate branch-provided values such as `DATABASE_URL`.
2. Copy `.env.example` to the ignored repository-root `.env` if needed, then set `BETTER_AUTH_SECRET`, `SMTP_URL`, and `SMTP_FROM`. Keep real credentials out of source control and chat.
3. Apply the Better Auth schema to the intended branch with `npx auth@1.7.32 migrate --config apps/ide/extensions/development-tools/functions/auth.ts`. This creates the self-managed tables; it does not migrate Managed Auth users.
4. Deploy the Function using `neon deploy --env .env`, then get its invocation URL with `neon functions get orbitauth`.
5. Set `BETTER_AUTH_URL` to the Function URL with `/api/auth`, then build and launch Orbit from `apps/ide/extensions/development-tools` with `npm run build` and `npm start`.

The Neon Managed Auth URL (`NEON_AUTH_BASE_URL`, whose host contains `neonauth`) is not the `orbitauth` Function URL and cannot be used as `BETTER_AUTH_URL`.

Neon Managed Auth remains enabled in `neon.ts` during this transition. No Neon deployment or database migration was run as part of implementing the client and Function source.

## Verification

Run the focused local checks from the desktop app directory:

```powershell
node --test auth-workflows.test.cjs renderer-navigation.test.cjs
npm run typecheck
npm run build
```

These checks cover mocked email registration/login/verification, session gating, renderer navigation, and compile/build integration. They do not verify live SMTP delivery, database migration, Neon Function deployment, or persistence across an actual Electron restart; those require configured credentials and a deployed branch.

## Out of scope

Authentication does not provision Orbit application profiles, assign Lecturer/Student roles, or authorize practical catalog, room, submission, or report operations. The Better Auth identity remains separate from local practical JSON and the Python service's SQLite records. Role-based authorization and integration of practical data with central persistence need separate design and verification.
