import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function komaApiPlugin(): Plugin {
  return {
    name: 'komarig-embedded-api',
    configureServer(server) {
      let cachedApp: ((req: any, res: any, next: any) => void) | null = null;
      let loadPromise: Promise<(req: any, res: any, next: any) => void> | null = null;

      const getApiApp = async () => {
        if (cachedApp) return cachedApp;
        if (!loadPromise) {
          loadPromise = server
            .ssrLoadModule('/server/apiApp.ts')
            .then((mod) => {
              const app = mod.createApiApp();
              cachedApp = app;
              return app;
            })
            .finally(() => {
              loadPromise = null;
            });
        }
        return loadPromise;
      };

      // Invalidate cached Express app and SSR module graph whenever any server/* file changes
      server.watcher.on('change', (file) => {
        const normalized = file.replace(/\\/g, '/');
        if (normalized.includes('/server/')) {
          cachedApp = null;
          loadPromise = null;
          const mods = server.moduleGraph.getModulesByFile(file);
          if (mods) {
            for (const mod of mods) {
              server.moduleGraph.invalidateModule(mod);
            }
          }
          const entryMods = server.moduleGraph.getModulesByFile(
            normalized.replace(/\/server\/.*$/, '/server/apiApp.ts')
          );
          if (entryMods) {
            for (const mod of entryMods) {
              server.moduleGraph.invalidateModule(mod);
            }
          }
        }
      });

      server.middlewares.use(async (req, res, next) => {
        if (req.url && (req.url === '/api' || req.url.startsWith('/api/'))) {
          try {
            const apiApp = await getApiApp();
            apiApp(req as any, res as any, next);
          } catch (err) {
            next(err as any);
          }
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
