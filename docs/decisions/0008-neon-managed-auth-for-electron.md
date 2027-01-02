# ADR 0008: Neon Managed Auth for Electron Email Authentication

- **Status:** Accepted for email/password scope; native social OAuth deferred

## Context

Orbit already uses Neon Managed Auth through `@neon/auth`. The Electron renderer needs sign-in and registration, safe session restoration, logout, and an automatic return to Home after authentication. The renderer is served from a loopback HTTP origin so Neon Auth receives a valid Origin header.

An earlier proposal called for system-browser OAuth with a loopback callback and PKCE. The current Neon SDK's OAuth handling is browser-context based. Better Auth's official Electron integration does describe a native desktop handoff, but it requires `@better-auth/electron` on a configurable Better Auth server, a server plugin, web proxy-client setup, and a trusted custom URI scheme. Neon Managed Auth does not expose arbitrary server plugins or that custom server configuration. This is not a drop-in integration for the current identity service.

## Decision

1. Keep Neon Managed Auth and its official SDK for email/password registration, sign-in, conditional email-code verification, session validation, and logout.
2. Use the SDK-managed session in Electron's default session. Do not copy auth tokens to local storage or add a second session manager.
3. Gate the Home/Dashboard behind a validated SDK session; sign-out and invalid/expired sessions return the app to sign-in.
4. Do not implement social OAuth with an embedded browser, a fabricated public callback, an unverified custom URI scheme, or a workaround that avoids provider policy.
5. Defer native social sign-in until Neon documents a compatible Managed Auth flow or a separately approved architecture provides the required native OAuth support.
6. Keep user-role provisioning and authorization of practical operations out of this change; they require a distinct data and access-control design.

## Consequences

- Email authentication uses the existing Neon project and requires only `NEON_AUTH_BASE_URL` in the root `.env`; `NEON_AUTH_CALLBACK_URL` is not used.
- Neon Auth localhost access must be enabled for the branch used by Electron.
- Mocked tests can verify UI workflow logic but not real account creation, email delivery, or durable Electron cookie behavior. Those require a live desktop acceptance test.
- Neon identity/session data remains separate from the local practical catalog, attempt JSON, and Python service SQLite.
- Orbit does not claim native system-browser social authentication or role-protected practical workflows.

## Revisit when

- Neon publishes a Managed Auth desktop/system-browser integration compatible with its fixed SDK/server configuration, or
- The product approves a separate auth service architecture after reviewing migration, data ownership, security, and operational impact.

## References

- [Neon Auth documentation](https://neon.com/docs/auth/overview.md)
- [Better Auth Electron integration](https://better-auth.com/docs/integrations/electron.md)
- [Google OAuth 2.0 for native apps](https://developers.google.com/identity/protocols/oauth2/native-app)
