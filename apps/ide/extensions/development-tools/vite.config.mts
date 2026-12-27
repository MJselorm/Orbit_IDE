import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = fileURLToPath(new URL('.', import.meta.url));
const envRoot = path.resolve(appRoot, '../../../..');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envRoot, 'VITE_');
  const authBaseUrl = (env.VITE_ORBIT_AUTH_BASE_URL ?? process.env.VITE_ORBIT_AUTH_BASE_URL)?.trim();
  const authOrigin = authBaseUrl ? new URL(authBaseUrl).origin : '';
  const contentSecurityPolicy = [
    "default-src 'self'",
    `connect-src 'self'${authOrigin ? ` ${authOrigin}` : ''}`,
    "img-src 'self' data: user-image:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "worker-src 'self' blob:",
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'self'"
  ].join('; ');
  const authPagesContentSecurityPolicy = `${contentSecurityPolicy}; frame-ancestors 'none'`;
  const authPagePaths = new Set(['/auth/login.html', '/auth/consent.html']);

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
        },
        configureServer(server) {
          server.middlewares.use((request, response, next) => {
            const pathname = request.url?.split('?', 1)[0] ?? '';
            if (authPagePaths.has(pathname)) {
              response.setHeader('Content-Security-Policy', authPagesContentSecurityPolicy);
            }
            next();
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((request, response, next) => {
            const pathname = request.url?.split('?', 1)[0] ?? '';
            if (authPagePaths.has(pathname)) {
              response.setHeader('Content-Security-Policy', authPagesContentSecurityPolicy);
            }
            next();
          });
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
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          main: path.resolve(appRoot, 'index.html'),
          authLogin: path.resolve(appRoot, 'auth/login.html'),
          authConsent: path.resolve(appRoot, 'auth/consent.html')
        }
      }
    }
  };
});
