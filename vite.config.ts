import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

/** The proxy's event API (typed loosely: this project has no Node type definitions). */
interface ProxyEvents {
  on(event: 'proxyReq', listener: (req: { removeHeader(name: string): void }) => void): void;
}

/**
 * The app calls the backend at /api/... on its own address, and Vite forwards those calls
 * to API_TARGET. Same-origin calls mean the backend's CORS list does not have to include
 * every port the app runs on.
 *
 *   API_TARGET=http://localhost:8080 npm run dev     (the default)
 *
 * or put API_TARGET=... in .env.local.
 */
export default defineConfig(({ mode }) => {
  // With an empty prefix loadEnv also returns shell variables, so API_TARGET=... npm run dev works.
  const env = loadEnv(mode, '.', '');
  const target = env.API_TARGET || 'http://localhost:8080';
  const api: ProxyOptions = {
    target,
    changeOrigin: true,
    // The browser's Origin is this app, not the backend; without it Spring treats the
    // forwarded call as a plain same-origin request.
    configure: (proxy) => (proxy as unknown as ProxyEvents).on('proxyReq', (req) => req.removeHeader('origin')),
  };
  return {
    plugins: [react()],
    server: { proxy: { '/api': api } },
    preview: { proxy: { '/api': api } },
  };
});
