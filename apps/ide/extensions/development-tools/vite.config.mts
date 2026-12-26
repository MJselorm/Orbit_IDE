import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const configDirectory = path.dirname(fileURLToPath(import.meta.url));
  const rootEnvironment = loadEnv(mode, path.resolve(configDirectory, '../../../..'), '');
  const authOrigin = rootEnvironment.NEON_AUTH_BASE_URL
    ? new URL(rootEnvironment.NEON_AUTH_BASE_URL).origin
    : '';
  const contentSecurityPolicy = [
    "default-src 'self'",
    `connect-src 'self'${authOrigin ? ` ${authOrigin}` : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "worker-src 'self' blob:",
    "script-src 'self'"
  ].join('; ');
  return {
    plugins: [
      react(),
      {
        name: 'orbit-auth-connect-csp',
        transformIndexHtml(html) {
          return html.replace(
            /<meta\b(?=[^>]*http-equiv=["']Content-Security-Policy["'])[^>]*>/i,
            `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy}" />`
          );
        }
      }
    ],
    base: './',
    define: {
      'import.meta.env.VITE_NEON_AUTH_URL': JSON.stringify(rootEnvironment.NEON_AUTH_BASE_URL ?? '')
    },
    server: {
      allowedHosts: ['worry-bonsai-turbojet.ngrok-free.dev']
    },
    build: { outDir: 'dist', emptyOutDir: true }
  };
});
