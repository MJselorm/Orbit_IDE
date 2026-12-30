const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createUntrustedChildEnvironment } = require("./child-environment.cjs");

test("removes credentials from environments passed to untrusted child processes", () => {
  const environment = createUntrustedChildEnvironment({
    PATH: "runtime-path",
    DATABASE_URL: "database-credential",
    DATABASE_URL_UNPOOLED: "direct-database-credential",
    ORBIT_AGENT_DATABASE_DIRECT_URL: "agent-database-credential",
    ORBIT_AGENT_API_TOKEN: "service-token",
    OPENROUTER_API_KEY: "provider-key",
    SUPABASE_PUBLISHABLE_KEY: "public-client-key",
    SUPABASE_SECRET_KEY: "service-secret-key",
    AWS_ACCESS_KEY_ID: "cloud-key-id",
    GOOGLE_APPLICATION_CREDENTIALS: "credential-file",
    TERM: "xterm-256color"
  });

  assert.deepEqual(environment, {
    PATH: "runtime-path",
    TERM: "xterm-256color"
  });
});
