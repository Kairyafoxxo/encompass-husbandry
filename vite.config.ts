import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (served from /repo-name/), Netlify, Cloudflare Pages or a custom domain.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['scale.svg', 'icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Encompass Husbandry',
        short_name: 'Encompass',
        description: 'Reptile care tracking: feedings, weights, sheds, breeding and records.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ],
  test: { environment: 'node', setupFiles: ['fake-indexeddb/auto'] }
});
