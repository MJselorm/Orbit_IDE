const ROLES = new Set(["student", "lecturer", "administrator"]);

function formatSupabaseError(error, fallback) {
  if (error instanceof Error && error.message && error.message !== "[object Object]") {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    const message = typeof error.message === "string" && error.message !== "[object Object]"
      ? error.message
      : null;
    const code = typeof error.code === "string" ? error.code : null;
    const details = typeof error.details === "string" ? error.details : null;
    const hint = typeof error.hint === "string" ? error.hint : null;
    const parts = [message, code && `code ${code}`, details, hint].filter(Boolean);
    if (parts.length) return `${fallback} ${parts.join("; ")}`;
  }
  return fallback;
}

function unwrap(result, fallback) {
  if (!result || typeof result !== "object") {
    throw new Error(fallback);
  }
  if (result.error) throw new Error(formatSupabaseError(result.error, fallback));
  return result.data ?? null;
}

function toOrbitUser(user, profile) {
  if (!user) return null;
  const rawRole = profile?.role;
  return {
    id: user.id,
    createdAt: user.created_at ? new Date(user.created_at) : new Date(0),
    updatedAt: user.updated_at ? new Date(user.updated_at) : new Date(0),
    email: user.email ?? "",
    emailVerified: Boolean(user.email_confirmed_at),
    name: profile?.display_name || user.user_metadata?.display_name ||
      user.user_metadata?.full_name || user.user_metadata?.name || user.email || "Orbit user",
    image: profile?.avatar_url ?? user.user_metadata?.avatar_url ?? null,
    role: ROLES.has(rawRole) ? rawRole : "student"
  };
}

async function restoreSession(client) {
  const sessionData = unwrap(await client.auth.getSession(), "Unable to read the Supabase session.");
  const session = sessionData?.session ?? null;
  if (!session) return { status: "signed-out", session: null, user: null };

  const userData = unwrap(await client.auth.getUser(), "Unable to validate the Supabase session.");
  if (!userData?.user) return { status: "signed-out", session: null, user: null };

  const profileResult = await client.from("profiles")
    .select("role, display_name, avatar_url")
    .eq("id", userData.user.id)
    .maybeSingle();
  const profileData = profileResult?.error ? null : profileResult?.data ?? null;
  return {
    status: "authenticated",
    session,
    user: toOrbitUser(userData.user, profileData)
  };
}

async function requireAuthenticatedSession(client, allowedRoles) {
  if (!client) throw new Error("Supabase authentication is not configured.");
  const current = await restoreSession(client);
  if (current.status !== "authenticated") {
    throw new Error("Sign in is required to use this feature.");
  }
  if (allowedRoles?.length && !allowedRoles.includes(current.user.role)) {
    throw new Error("Your account does not have permission to use this feature.");
  }
  return current;
}

async function createGoogleOAuthUrl(client, redirectTo) {
  const data = unwrap(
    await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true }
    }),
    "Unable to start Google sign-in."
  );
  if (typeof data?.url !== "string") throw new Error("Supabase did not return a Google sign-in URL.");
  return data.url;
}

async function completeGoogleOAuth(client, code) {
  unwrap(
    await client.auth.exchangeCodeForSession(code),
    "Unable to complete Google sign-in."
  );
  return restoreSession(client);
}

async function signOut(client) {
  unwrap(await client.auth.signOut(), "Unable to sign out.");
}

module.exports = {
  completeGoogleOAuth,
  createGoogleOAuthUrl,
  formatSupabaseError,
  requireAuthenticatedSession,
  restoreSession,
  signOut
};