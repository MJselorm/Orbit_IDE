# Database Infrastructure

Owns database operational guidance, storage location, backup/recovery, and migration operations.

## Current status

- Electron practical catalogs and attempts are profile-local JSON; the AI service uses profile-local SQLite when Electron launches it.
- An existing linked Neon/Postgres schema was migrated in the earlier database setup. It contains user, assessment/participant, and agent-task foundations, but no practical-course/question/submission schema.
- The practical UI is not connected to Neon or the FastAPI assessment routes. No schema change or data migration was performed during the Orbit release-readiness audit.

See [the data map and proposed migration steps](../../docs/architecture/database.md) before changing database routing. Never place a Postgres credential in the desktop renderer or connect untrusted practical code directly to the database.
