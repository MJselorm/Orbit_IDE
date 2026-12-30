import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = fileURLToPath(new URL('.', import.meta.url));
const envRoot = path.resolve(appRoot, '../../../..');
const authEnvRoot = path.resolve(appRoot, 'auth');

export default defineConfig(({ mode }) => {
  const authEnv = loadEnv(mode, authEnvRoot, '');
  const supabaseUrl = (authEnv.SUPABASE_URL ?? process.env.SUPABASE_URL)?.trim();
  const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : '';
  const contentSecurityPolicy = [
    "default-src 'self'",
    `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin}` : ''}`,
    "img-src 'self' data: user-image:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "worker-src 'self' blob:",
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'self'"
  ].join('; ');
  return {
    root: appRoot,
    envDir: envRoot,
    plugins: [
      react(),
      {
        name: 'orbit-renderer-csp',
        transformIndexHtml(html) {
          return html.replace(
            /<meta\b(?=[^>]*http-equiv=["']Content-Security-Policy["'])[^>]*>/i,
            `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy}" />`
          );
        }
      }
    ],
    base: './',
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      allowedHosts: ['worry-bonsai-turbojet.ngrok-free.dev']
    },
    build: { outDir: 'dist', emptyOutDir: true }
  };
});
