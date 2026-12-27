interface AuthResponse {
  data?: unknown;
  error?: unknown;
}

interface AuthClient {
  signIn: {
    email(credentials: { email: string; password: string }): Promise<AuthResponse>;
  };
  signUp: {
    email(credentials: { email: string; password: string; name: string }): Promise<AuthResponse>;
  };
  emailOtp: {
    sendVerificationOtp(input: { email: string; type: "email-verification" }): Promise<AuthResponse>;
    verifyEmail(input: { email: string; otp: string }): Promise<AuthResponse>;
  };
  getSession(): Promise<AuthResponse>;
  signOut(): Promise<AuthResponse>;
}

type AuthenticatedSession = {
  status: "authenticated";
  session: Record<string, unknown>;
  user: { emailVerified?: boolean; email?: string; name?: string } & Record<string, unknown>;
};

type SignedOutSession = {
  status: "signed-out";
  session: null;
  user: null;
};

type EmailAuthResult =
  | AuthenticatedSession
  | { status: "verification-required"; session: null; user: Record<string, unknown> }
  | { status: "no-session"; session: null; user: Record<string, unknown> | null };

type VerifiedEmail = { status: "verified"; session: null; user: null };

export function authenticateWithEmail(
  authClient: AuthClient,
  mode: "sign-in" | "sign-up",
  credentials: { email: string; password: string; name?: string }
): Promise<AuthenticatedSession | EmailAuthResult>;
export function getAuthErrorMessage(error: unknown, fallback: string): string;
export function getAuthGateState(sessionState: {
  isPending?: boolean;
  error?: unknown;
  data?: { session?: unknown; user?: unknown } | null;
} | null | undefined): "loading" | "error" | "authenticated" | "login";
export function resendEmailVerificationCode(authClient: AuthClient, email: string): Promise<void>;
export function restoreSession(authClient: AuthClient): Promise<AuthenticatedSession | SignedOutSession>;
export function signOut(authClient: AuthClient): Promise<void>;
export function verifyEmailWithCode(
  authClient: AuthClient,
  email: string,
  otp: string
): Promise<AuthenticatedSession | VerifiedEmail>;
