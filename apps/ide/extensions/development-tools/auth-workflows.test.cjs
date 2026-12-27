const assert = require("node:assert/strict");
const test = require("node:test");
const {
  authenticateWithEmail,
  getAuthErrorMessage,
  getAuthGateState,
  requireAuthenticatedSession,
  resendEmailVerificationCode,
  restoreSession,
  signOut,
  verifyEmailWithCode
} = require("./src/services/auth-workflows.cjs");

function makeClient({ authResult, sessionResult, verifyResult, signOutResult } = {}) {
  const calls = [];
  const client = {
    signIn: {
      email: async (input) => {
        calls.push(["signIn.email", input]);
        return authResult ?? { data: { user: { emailVerified: true } }, error: null };
      }
    },
    signUp: {
      email: async (input) => {
        calls.push(["signUp.email", input]);
        return authResult ?? { data: { user: { emailVerified: true } }, error: null };
      }
    },
    emailOtp: {
      sendVerificationOtp: async (input) => {
        calls.push(["sendVerificationOtp", input]);
        return { data: null, error: null };
      },
      verifyEmail: async (input) => {
        calls.push(["verifyEmail", input]);
        return verifyResult ?? { data: null, error: null };
      }
    },
    getSession: async () => {
      calls.push(["getSession"]);
      return sessionResult ?? {
        data: {
          session: { id: "session-1", expiresAt: "2030-01-01T00:00:00.000Z" },
          user: { email: "student@example.test", name: "Student", emailVerified: true }
        },
        error: null
      };
    },
    signOut: async () => {
      calls.push(["signOut"]);
      return signOutResult ?? { data: null, error: null };
    }
  };
  return { calls, client };
}

test("email registration and login confirm the Better Auth session before authentication succeeds", async () => {
  const registration = makeClient();
  const signUpResult = await authenticateWithEmail(registration.client, "sign-up", {
    email: "student@example.test",
    password: "correct-horse-battery",
    name: "Student"
  });
  assert.equal(signUpResult.status, "authenticated");
  assert.deepEqual(registration.calls.map(([name]) => name), ["signUp.email", "getSession"]);

  const login = makeClient();
  const signInResult = await authenticateWithEmail(login.client, "sign-in", {
    email: "student@example.test",
    password: "correct-horse-battery",
    name: "Student"
  });
  assert.equal(signInResult.status, "authenticated");
  assert.deepEqual(login.calls.map(([name]) => name), ["signIn.email", "getSession"]);
});

test("failed login propagates the auth error without a session-shaped success", async () => {
  const failure = { code: "INVALID_EMAIL_OR_PASSWORD" };
  const { client, calls } = makeClient({
    authResult: { data: null, error: failure }
  });
  await assert.rejects(
    authenticateWithEmail(client, "sign-in", {
      email: "student@example.test",
      password: "wrong-password",
      name: "Student"
    }),
    (error) => error === failure
  );
  assert.deepEqual(calls.map(([name]) => name), ["signIn.email"]);
});

test("required verification shows the code step and completes via email OTP", async () => {
  const { client, calls } = makeClient({
    authResult: { data: { user: { emailVerified: false } }, error: null },
    sessionResult: { data: null, error: null },
    verifyResult: { data: { status: "verified" }, error: null }
  });
  const registration = await authenticateWithEmail(client, "sign-up", {
    email: "student@example.test",
    password: "correct-horse-battery",
    name: "Student"
  });
  assert.equal(registration.status, "verification-required");

  await resendEmailVerificationCode(client, "student@example.test");
  const verified = await verifyEmailWithCode(client, "student@example.test", "123456");
  assert.equal(verified.status, "verified");
  assert.deepEqual(calls.map(([name]) => name), [
    "signUp.email",
    "getSession",
    "sendVerificationOtp",
    "verifyEmail",
    "getSession"
  ]);
  assert.deepEqual(calls[2][1], { email: "student@example.test", type: "email-verification" });
});

test("session restoration distinguishes an expired or absent session from a valid one", async () => {
  const signedOut = makeClient({ sessionResult: { data: null, error: null } });
  assert.equal((await restoreSession(signedOut.client)).status, "signed-out");

  const signedIn = makeClient();
  assert.equal((await restoreSession(signedIn.client)).status, "authenticated");
  assert.equal(getAuthGateState({ isPending: true, data: null }), "loading");
  assert.equal(getAuthGateState({ isPending: false, data: null }), "login");
  assert.equal(getAuthGateState({
    isPending: false,
    data: { session: { id: "session-1" }, user: { email: "student@example.test" } }
  }), "authenticated");
  assert.equal(getAuthGateState({ isPending: false, error: new Error("offline"), data: null }), "error");
});

test("execution authorization rejects missing and signed-out sessions", async () => {
  await assert.rejects(requireAuthenticatedSession(null), /Authentication is not configured/);
  const signedOut = makeClient({ sessionResult: { data: null, error: null } });
  await assert.rejects(requireAuthenticatedSession(signedOut.client), /Sign in is required/);

  const signedIn = makeClient();
  assert.equal((await requireAuthenticatedSession(signedIn.client)).status, "authenticated");
});

test("logout propagates failures and error text always has a safe fallback", async () => {
  const { client, calls } = makeClient();
  await signOut(client);
  assert.deepEqual(calls.map(([name]) => name), ["signOut"]);

  const failure = new Error("server unavailable");
  const failingClient = makeClient({ signOutResult: { data: null, error: failure } });
  await assert.rejects(signOut(failingClient.client), (error) => error === failure);
  assert.equal(getAuthErrorMessage({ message: undefined }, "Unable to authenticate."), "Unable to authenticate.");
  assert.equal(getAuthErrorMessage("Invalid credentials", "Unable to authenticate."), "Invalid credentials");
});
