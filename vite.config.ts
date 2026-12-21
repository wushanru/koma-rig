import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function komaApiPlugin(): Plugin {
  return {
    name: 'komarig-embedded-api',
    async configureServer(server) {
      const { createApiApp } = await import('./server/apiApp.ts');
      const apiApp = createApiApp();
      server.middlewares.use((req, res, next) => {
        if (req.url && (req.url === '/api' || req.url.startsWith('/api/'))) {
          apiApp(req as any, res as any, next);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), komaApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
});
