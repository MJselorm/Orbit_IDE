const assert = require("node:assert/strict");
const test = require("node:test");
const {
  completeGoogleOAuth,
  createGoogleOAuthUrl,
  requireAuthenticatedSession,
  restoreSession
} = require("./src/services/supabase-auth.cjs");

function makeClient({ session, user, role = "student", profileError } = {}) {
  const calls = [];
  const client = {
    auth: {
      getSession: async () => ({ data: { session: session ?? null }, error: null }),
      getUser: async () => ({ data: { user: user ?? null }, error: null }),
      signInWithOAuth: async (input) => {
        calls.push(["signInWithOAuth", input]);
        return { data: { url: "https://project.supabase.co/auth/v1/authorize?provider=google" }, error: null };
      },
      exchangeCodeForSession: async (code) => {
        calls.push(["exchangeCodeForSession", code]);
        return { data: { session, user }, error: null };
      }
    },
    from: (table) => {
      assert.equal(table, "profiles");
      return {
        select: (columns) => {
          calls.push(["profileSelect", columns]);
          return {
            eq: (_column, userId) => ({
              maybeSingle: async () => {
                calls.push(["profileFor", userId]);
                return { data: profileError ? null : { role, display_name: "Orbit User" }, error: profileError ?? null };
              }
            })
          };
        }
      };
    }
  };
  return { calls, client };
}

const validUser = {
  id: "user-1",
  email: "student@example.test",
  created_at: "2026-01-01T00:00:00.000Z",
  email_confirmed_at: "2026-01-02T00:00:00.000Z"
};
const validSession = { access_token: "test-token", expires_at: 1893456000 };

test("session restoration validates the Supabase user and loads the database role", async () => {
  const { client, calls } = makeClient({ session: validSession, user: validUser, role: "lecturer" });
  const restored = await restoreSession(client);
  assert.equal(restored.status, "authenticated");
  assert.equal(restored.user.role, "lecturer");
  assert.equal(restored.user.emailVerified, true);
  assert.deepEqual(calls.map(([name]) => name), ["profileSelect", "profileFor"]);
});

test("session restoration preserves structured Supabase errors for IPC", async () => {
  const { client } = makeClient({ session: validSession, user: validUser });
  client.auth.getUser = async () => ({
    data: { user: null },
    error: { message: "Invalid JWT", code: "bad_jwt", status: 401 }
  });
  await assert.rejects(restoreSession(client), /Unable to validate the Supabase session\. Invalid JWT; code bad_jwt/);
});

test("session restoration remains signed in with student privileges when the profile lookup fails", async () => {
  const { client } = makeClient({
    session: validSession,
    user: validUser,
    profileError: { message: "Could not find the table public.profiles", code: "PGRST205" }
  });
  const restored = await restoreSession(client);
  assert.equal(restored.status, "authenticated");
  assert.equal(restored.user.role, "student");
  assert.equal(restored.user.email, validUser.email);
  await assert.rejects(
    requireAuthenticatedSession(client, ["lecturer", "administrator"]),
    /does not have permission/
  );
});

test("signed-out users and users without a required role are rejected", async () => {
  const signedOut = makeClient();
  await assert.rejects(requireAuthenticatedSession(signedOut.client), /Sign in is required/);

  const student = makeClient({ session: validSession, user: validUser, role: "student" });
  await assert.rejects(
    requireAuthenticatedSession(student.client, ["lecturer", "administrator"]),
    /does not have permission/
  );
});

test("lecturer operations accept a lecturer profile", async () => {
  const lecturer = makeClient({ session: validSession, user: validUser, role: "lecturer" });
  const result = await requireAuthenticatedSession(lecturer.client, ["lecturer", "administrator"]);
  assert.equal(result.user.role, "lecturer");
});

test("starts Google OAuth with the app callback URI", async () => {
  const { client, calls } = makeClient();
  const redirectTo = "com.mjselorm.orbit://auth/callback";
  const url = await createGoogleOAuthUrl(client, redirectTo);
  assert.equal(url, "https://project.supabase.co/auth/v1/authorize?provider=google");
  assert.deepEqual(calls, [["signInWithOAuth", {
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true }
  }]]);
});

test("completes Google PKCE callback and restores the verified profile", async () => {
  const { client, calls } = makeClient({ session: validSession, user: validUser });
  const result = await completeGoogleOAuth(client, "pkce-code");
  assert.equal(result.status, "authenticated");
  assert.equal(result.user.role, "student");
  assert.deepEqual(calls.map(([name]) => name), [
    "exchangeCodeForSession",
    "profileSelect",
    "profileFor"
  ]);
});