import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { appHasLink } from './server/assistant-link/deployment.js'

// What the service worker precaches, handed straight to Workbox.
// Exported, with the pack's runtime rules below, for
// tests/pack-build.test.mjs.
export const PRECACHE = {
  // The sounds (public/sounds, ~100 KB for both formats) are
  // precached too: the gym is where the app is used offline.
  globPatterns: ['**/*.{js,css,html,ico,png,webp,svg,otf,woff,woff2}', 'sounds/*.{m4a,mp3}'],
  // The old design lives at /classic/ with a service worker of its
  // own; this one must not answer its pages with the new app. The
  // heavy PNG art is the old design's; the new one ships WebP copies
  // (~12× lighter), so the PNGs stay out of this precache.
  //
  // The art pack (dist/pack, ~14 MB, built by scripts/build.mjs) is
  // downloaded on request into IndexedDB. It must never ride along in
  // the precache, which every visitor installs in full — and its
  // stills are WebP, which globPatterns would otherwise take.
  globIgnores: [
    'classic/**', 'pack/**',
    'assets/muscle_*.png', 'assets/rank_*.png', 'assets/hero_*.png', 'assets/ach_*.png',
    'assets/goalc_*.png', 'assets/challenge_*.png', 'assets/cardio.png',
    'fonts/Zanjabeel-*.otf',
  ],
  // Which URLs Workbox precaches without a revision, trusting the name
  // alone. vite-plugin-pwa's default is everything under assets/ — but
  // public/assets lands there too, so ach_consistency.webp went in with
  // no revision, and once more (via includeAssets) with one. Workbox
  // refuses one URL with two revisions: the worker threw at startup
  // and cached nothing, and every launch fetched the JS, the fonts and
  // the medal art again. Only the files Vite names by their content
  // (assets/index-AbC123_x.js) can skip the revision; a public picture
  // keeps its own, so a redrawn one under the same name still updates.
  // scripts/build.mjs fails the build if either goes wrong again.
  dontCacheBustURLsMatching: /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/,
}

// Two runtime rules look after the pack, which this site serves at
// /pack/. Workbox copies each urlPattern into sw.js as source text, so
// they use nothing from this file.
export const PACK_RUNTIME_CACHING = [
  {
    // Exercise stills render straight off /pack/i/ for anyone who
    // never downloaded the pack. Content-addressed filenames make
    // CacheFirst exactly right: a URL's bytes can never change,
    // so the first view is also the last fetch. Stills only — the
    // loops play from the downloaded pack, and a video's range
    // requests are no job for CacheFirst. The cache name is the
    // one the bucket's stills used, so its size cap retires them.
    // The pack's own download (src/assets/download.js asks with
    // cache:'no-store') goes past this cache: it keeps every file it
    // fetches itself, and a second copy here would be ~10 MB for nothing.
    urlPattern: ({ url, sameOrigin, request }) => sameOrigin && request?.cache !== 'no-store' &&
      /^\/pack\/i\/[0-9a-f]{64}\.webp$/.test(url.pathname),
    handler: 'CacheFirst',
    options: {
      cacheName: 'meran-pack-remote',
      expiration: { maxEntries: 220, maxAgeSeconds: 60 * 60 * 24 * 180, purgeOnQuotaError: true },
      cacheableResponse: { statuses: [200] },
    },
  },
  {
    // The manifest is the one file that changes: always ask the
    // network first, and keep the last copy so the stills above
    // still find their URLs offline in the gym.
    urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname === '/pack/manifest.json',
    handler: 'NetworkFirst',
    options: {
      cacheName: 'meran-pack-manifest',
      networkTimeoutSeconds: 6,
      expiration: { maxEntries: 1 },
      cacheableResponse: { statuses: [200] },
    },
  },
]

export default defineConfig({
  // «ربط المساعد» is in the build only where it is switched on: the
  // production deployment, or a build asked for it with
  // VITE_ASSISTANT_LINK=1 (server/assistant-link/deployment.js). A
  // literal, so any other build drops the link's code altogether.
  define: { 'globalThis.__ASSISTANT_LINK__': JSON.stringify(appHasLink()) },
  plugins: [
    react(),
    VitePWA({
      // A new version waits while a page of the old one is open, and the
      // app lets it in at a quiet moment (src/appUpdate.js, which also
      // registers the worker — hence no injected registerSW.js). Taking
      // over at once (autoUpdate's skipWaiting) deleted the old version's
      // chunks from under the running page: «خطتي» then failed to load
      // and the app went black.
      registerType: 'prompt',
      injectRegister: false,
      // No includeAssets: globPatterns above already takes what public/
      // should precache, and includeAssets would add it all a second
      // time — past globIgnores, heavy PNGs included (12.7 MB). The
      // manifest's icons are in globPatterns' reach too, so they are not
      // added again either: every URL goes into the precache once.
      includeManifestIcons: false,
      manifest: {
        name: 'مران | MERAN',
        short_name: 'مران',
        description: 'تطبيق مران لتتبع التمارين والوصول إلى قمة اللياقة',
        start_url: '/',
        display: 'standalone',
        background_color: '#030404',
        theme_color: '#030404',
        orientation: 'portrait',
        lang: 'ar',
        icons: [
          { src: '/assets/meran-app-icon-transparent-180.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
          { src: '/assets/meran-app-icon-transparent-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // No skipWaiting: the generated sw.js waits for a SKIP_WAITING
        // message instead. clientsClaim: a first install still controls
        // the page it was installed from, so the app works offline at once.
        skipWaiting: false,
        clientsClaim: true,
        cacheId: 'meran-v1',
        ...PRECACHE,
        // …nor the link's server pages (api/assistant.js): an assistant's
        // sign-in page is the server's to answer, never the app shell.
        navigateFallbackDenylist: [/^\/classic\//, /^\/pack\//, /^\/api\//, /^\/mcp(\/|$)/, /^\/\.well-known\//],
        // Off on purpose. Workbox's cleanup deletes every '-precache-'
        // cache whose name CONTAINS this worker's scope, and the root
        // scope (https://host/) is inside the old design's cache name
        // (meran-classic-precache-v2-https://host/classic/): each
        // activation here would take /classic/ offline until it was
        // opened online again. It has nothing to do for us anyway: this
        // precache is 'meran-v1-precache-v2-<scope>' on every deploy, and
        // no older root precache exists to clear — the worker had thrown
        // at startup since its first commit (see dontCacheBustURLsMatching).
        cleanupOutdatedCaches: false,
        runtimeCaching: [
          ...PACK_RUNTIME_CACHING,
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})
