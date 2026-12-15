import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Environment files live in env/: `--mode hod|faculty|student|tutor` loads env/.env.<mode>, which
// labels the portal. The root .env (backend settings, copied from env/.env.example) can still set
// API_PORT and SHARE_HOSTS for the dev server. Each running frontend gets its own dependency cache so
// several can run side by side.
const ENV_DIR = 'env';

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...loadEnv(mode, ENV_DIR, '') };
  // Only API_PORT: PORT is often set for the dev server itself (by launchers and hosts), which would point the proxy back at Vite.
  const apiPort = env.API_PORT || '4000';
  return {
    plugins: [react()],
    envDir: ENV_DIR,
    cacheDir: mode === 'development' || mode === 'production' ? 'node_modules/.vite' : `node_modules/.vite-${mode}`,
    server: {
      // Sharing through a tunnel (Cloudflare quick tunnels, or more hosts in SHARE_HOSTS, comma-separated):
      // Vite refuses requests for host names it does not know, so list the tunnel domains here.
      allowedHosts: ['.trycloudflare.com', ...String(env.SHARE_HOSTS || '').split(',').map(host => host.trim()).filter(Boolean)],
      proxy: {
        '/api': `http://127.0.0.1:${apiPort}`
      }
    }
  };
});
