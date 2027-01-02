import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  auth: true,
  functions: {
    orbitauth: {
      name: "Orbit Authentication",
      source: "apps/ide/extensions/development-tools/functions/auth.ts",
      env: {
        BETTER_AUTH_SECRET: { value: process.env.BETTER_AUTH_SECRET, required: true },
        SMTP_URL: { value: process.env.SMTP_URL, required: true },
        SMTP_FROM: { value: process.env.SMTP_FROM, required: true }
      }
    }
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
