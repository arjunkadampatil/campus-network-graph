/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import vercel from './vercel.json' with { type: 'json' };

const prodHeaders = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

function preloadFonts(): Plugin {
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml(_html, ctx) {
      const files = Object.keys(ctx.bundle ?? {}).filter((f) => /(inter|plus-jakarta-sans)-latin-wght-normal-.*\.woff2$/.test(f));
      return files.map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `/${f}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' }));
    },
  };
}

/** Serves dist/<route>/index.html for /<route>, as Vercel does, so local checks see the prerendered page. */
function prerenderedRoutes(): Plugin {
  return {
    name: 'prerendered-routes',
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [path, query] = (req.url ?? '/').split('?');
        if (path !== '/' && !path.includes('.') && existsSync(`dist${path}/index.html`)) req.url = `${path}/index.html${query ? `?${query}` : ''}`;
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFonts(), prerenderedRoutes()],
  preview: { headers: prodHeaders },
  build: { target: 'es2022' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: { provider: 'v8', include: ['src/**'], exclude: ['src/**/*.test.*', 'src/test/**', 'src/main.tsx'] },
  },
});
