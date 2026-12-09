import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registro feito em src/pwa-update.ts (com checagem de versão nova)
      workbox: {
        // Páginas do Firebase (login com Google em /__/auth/) nunca podem cair no app offline
        navigateFallbackDenylist: [/^\/__\//],
        cleanupOutdatedCaches: true,
        // versão nova assume na hora (sem esperar fechar todas as abas)
        skipWaiting: true,
        clientsClaim: true,
      },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FORGE — Montador de Treinos',
        short_name: 'FORGE',
        description: 'Monte fichas, registre treinos e acompanhe sua evolução.',
        theme_color: '#0f1115',
        background_color: '#0f1115',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
