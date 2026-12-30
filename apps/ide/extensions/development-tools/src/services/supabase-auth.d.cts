import type { OrbitAuthUser } from '../types/bridge';

export function completeGoogleOAuth(client: unknown, code: string): Promise<{
  status: 'authenticated';
  session: { expires_at: number };
  user: OrbitAuthUser;
}>;
export function createGoogleOAuthUrl(client: unknown, redirectTo: string): Promise<string>;
export function requireAuthenticatedSession(client: unknown, allowedRoles?: string[]): Promise<{
  status: 'authenticated';
  session: { expires_at: number };
  user: OrbitAuthUser;
}>;
export function restoreSession(client: unknown): Promise<{
  status: 'authenticated' | 'signed-out';
  session: { expires_at: number } | null;
  user: OrbitAuthUser | null;
}>;
export function signOut(client: unknown): Promise<void>;