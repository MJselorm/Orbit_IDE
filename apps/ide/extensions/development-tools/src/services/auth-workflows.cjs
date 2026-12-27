function unwrapResult(result) {
  if (!result || typeof result !== "object" || !("error" in result)) {
    throw new Error("Better Auth returned an invalid response.");
  }
  if (result.error) throw result.error;
  return result.data ?? null;
}

async function restoreSession(authClient) {
  const data = unwrapResult(await authClient.getSession());
  if (data?.session && data?.user) {
    return { status: "authenticated", session: data.session, user: data.user };
  }
  return { status: "signed-out", session: null, user: null };
}

async function requireAuthenticatedSession(authClient) {
  if (!authClient) {
    throw new Error("Authentication is not configured.");
  }
  const session = await restoreSession(authClient);
  if (session.status !== "authenticated") {
    throw new Error("Sign in is required to run code, use the terminal, or run tests.");
  }
  return session;
}

async function authenticateWithEmail(authClient, mode, credentials) {
  const response = unwrapResult(mode === "sign-up"
    ? await authClient.signUp.email(credentials)
    : await authClient.signIn.email(credentials));
  const currentSession = await restoreSession(authClient);
  if (currentSession.status === "authenticated") return currentSession;

  const user = response && typeof response === "object" && "user" in response
    ? response.user
    : null;
  if (mode === "sign-up" && user?.emailVerified === false) {
    return { status: "verification-required", session: null, user };
  }
  return { status: "no-session", session: null, user };
}

async function resendEmailVerificationCode(authClient, email) {
  unwrapResult(await authClient.emailOtp.sendVerificationOtp({
    email,
    type: "email-verification"
  }));
}

async function verifyEmailWithCode(authClient, email, otp) {
  unwrapResult(await authClient.emailOtp.verifyEmail({ email, otp }));
  const currentSession = await restoreSession(authClient);
  return currentSession.status === "authenticated"
    ? currentSession
    : { status: "verified", session: null, user: null };
}

async function signOut(authClient) {
  unwrapResult(await authClient.signOut());
}

function getAuthGateState(sessionState) {
  if (sessionState?.isPending) return "loading";
  if (sessionState?.error) return "error";
  return sessionState?.data?.session && sessionState?.data?.user
    ? "authenticated"
    : "login";
}

function getAuthErrorMessage(error, fallback) {
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object" && "message" in error &&
      typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

module.exports = {
  authenticateWithEmail,
  getAuthErrorMessage,
  getAuthGateState,
  requireAuthenticatedSession,
  resendEmailVerificationCode,
  restoreSession,
  signOut,
  verifyEmailWithCode
};
