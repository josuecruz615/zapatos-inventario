import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// El catálogo para clientes (/c/<token>) es una página aparte de la aplicación.
// En Netlify lo resuelve netlify.toml; aquí se imita para `npm run dev` y `npm run preview`.
const rutaCatalogo: Connect.NextHandleFunction = (req, _res, next) => {
  if (req.url && /^\/c\/[^/?#]*\/?(\?.*)?$/.test(req.url)) req.url = '/vitrina.html'
  next()
}
const catalogoPublico = (): Plugin => ({
  name: 'catalogo-publico',
  configureServer: (s) => { s.middlewares.use(rutaCatalogo) },
  configurePreviewServer: (s) => { s.middlewares.use(rutaCatalogo) },
  // La página de las clientas no debe ofrecer "instalar la aplicación".
  closeBundle() {
    const archivo = fileURLToPath(new URL('./dist/vitrina.html', import.meta.url))
    if (existsSync(archivo)) writeFileSync(archivo, readFileSync(archivo, 'utf8').replace(/\s*<link rel="manifest"[^>]*>/, ''))
  },
})

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        vitrina: fileURLToPath(new URL('./vitrina.html', import.meta.url)),
      },
    },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // El registro se hace a mano en src/main.tsx para que el catálogo público
      // (vitrina.html) no instale la aplicación en el teléfono de las clientas.
      injectRegister: false,
      includeAssets: ['favicon.ico', 'favicon-96.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'ZAPATONGT · Inventario y ventas',
        short_name: 'ZAPATONGT',
        description: 'Control de inventario, ventas y clientes de ZAPATONGT',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#fafafa',
        theme_color: '#fafafa',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // El catálogo público no pasa por la aplicación ni por su caché.
        navigateFallbackDenylist: [/^\/c\//, /^\/vitrina\.html/, /^\/inicio\.html/],
        globIgnores: ['vitrina.html', 'assets/vitrina-*', 'inicio.html', 'logo-zapatongt.png'],
        // Fotos de productos: se guardan en caché para que el catálogo cargue rápido.
        runtimeCaching: [
          {
            urlPattern: /\/storage\/v1\/object\/public\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fotos-productos',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    catalogoPublico(),
  ],
})
