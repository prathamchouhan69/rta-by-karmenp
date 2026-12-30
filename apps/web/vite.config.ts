import { resolve } from 'node:path';
import { cpSync, existsSync } from 'node:fs';
import { defineConfig, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  resolve: {
    alias: {
      '@karm/shared': resolve(__dirname, '../../packages/shared/src/index.ts'),
      // Legacy import specifier resolves to first-party proprietary KARM SVG glyphs.
      'lucide-react': resolve(__dirname, 'src/components/common/KarmSvgIcons.tsx'),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime', 'recharts', 'zod'],
  },
  plugins: [
    react(),
    {
      name: 'copy-available-public-assets',
      apply: 'build',
      writeBundle({ dir }) {
        if (!dir) return;
        // Historical video links point to an author machine. Never replace
        // their content with unrelated clips or fail to ship the app shell.
        const publicDir = resolve(__dirname, 'public');
        const legacyVideoDir = resolve(publicDir, 'references/videos');
        cpSync(publicDir, dir, {
          recursive: true,
          dereference: true,
          filter: (path) => !path.startsWith(`${legacyVideoDir}/`) || existsSync(path),
        });
      },
    },
    // This plugin supports Vite 5 at runtime, but its hoisted peer resolves to
    // another Vite major in this workspace, with incompatible declaration types.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: false,
      filename: 'sw.js',
      devOptions: {
        enabled: false,
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff2}', 'manifest.json'],
        // The PDF worker and larger route chunks also belong to the app shell.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [
          /^\/(?:api|v1|health|healthz|readyz)(?:\/|$)/,
          /^\/flux\/(?!(?:copilot|chat)(?:\/|$))/,
          /\/[^/?]+\.[^/]+$/,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(?:api|v1|flux|health|healthz|readyz)(?:\/|$)/.test(url.pathname),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url, sameOrigin, request }) =>
              sameOrigin && request.destination === 'image' && /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'karm-static-images',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }) as unknown as PluginOption,
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    hmr: false,
    fs: {
      allow: [resolve(__dirname, '../..')],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/flux': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    copyPublicDir: false,
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) {
            return 'vendor-react';
          }
          if (id.includes('/firebase/') || id.includes('/@firebase/')) {
            return 'vendor-firebase';
          }
          if (id.includes('/recharts/') || id.includes('/victory-vendor/')) {
            return 'vendor-recharts';
          }
          if (id.includes('/d3-') || id.includes('/lodash/')) {
            return 'vendor-d3';
          }
          if (id.includes('/framer-motion/')) {
            return 'vendor-motion';
          }
          return undefined;
        },
      },
    },
  },
});
