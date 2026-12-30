import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative links, because GitHub Pages serves the app from /<repo name>/, not from /
  base: './',
  plugins: [
    VitePWA({
      // Saves every file on the phone so the app opens with no signal. Updates download in
      // the background and appear on the next full open, never in the middle of an entry.
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      workbox: { globPatterns: ['**/*.{html,js,css,json,png}'] }, // json = the USDA data
      manifest: {
        name: 'Food tracker',
        short_name: 'Food',
        display: 'standalone', // no Safari bars
        start_url: './',
        scope: './',
        background_color: '#ffffff',
        theme_color: '#1f6fca',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
