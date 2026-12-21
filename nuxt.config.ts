import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  modules: ['@pinia/nuxt', '@vite-pwa/nuxt'],
  css: ['~/assets/main.css'],
  vite: { plugins: [tailwindcss()] },
  devtools: { enabled: false },
  telemetry: false,

  app: {
    head: {
      htmlAttrs: { lang: 'de' },
      title: 'Paschwerk',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      meta: [
        { name: 'description', content: 'Würfelspiel mit fünf Würfeln: an einem Gerät oder online, ohne Installation.' },
        { name: 'theme-color', content: '#e9ebe8', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#131614', media: '(prefers-color-scheme: dark)' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },

  runtimeConfig: {
    supabaseSecretKey: '',
    /** "memory" erzwingt den RAM-Speicher auch im Produktions-Build (nur zum Testen). */
    roomStore: '',
    public: { supabaseUrl: '', supabasePublishableKey: '' },
  },

  routeRules: { '/api/**': { headers: { 'cache-control': 'no-store' } } },
  // Die Startseite wird vorab erzeugt, damit der Service Worker sie offline ausliefern kann.
  nitro: {
    prerender: { routes: ['/'] },
    // Server in Frankfurt, nah an der Supabase-Datenbank.
    vercel: { functions: { regions: ['fra1'] } },
  },

  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Paschwerk',
      short_name: 'Paschwerk',
      description: 'Würfelspiel mit fünf Würfeln',
      lang: 'de',
      start_url: '/',
      display: 'standalone',
      background_color: '#e9ebe8',
      theme_color: '#e9ebe8',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    generateSW: {
      globPatterns: ['**/*.{js,css,html,svg,png,json}'],
      navigateFallback: '/',
      navigateFallbackDenylist: [/^\/api\//],
    },
  },
})
