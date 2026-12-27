import { createAuthClient } from '@neon/auth';

const authBaseUrl = import.meta.env.VITE_ORBIT_AUTH_BASE_URL?.trim();

if (!authBaseUrl) {
  throw new Error('VITE_ORBIT_AUTH_BASE_URL must point to the development Neon Auth issuer.');
}

export const authClient = createAuthClient(authBaseUrl);

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) {
    return error.message;
  }
  return fallback;
}

export function hasStatus(error: unknown, status: number): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'status' in error &&
    error.status === status
  );
}
