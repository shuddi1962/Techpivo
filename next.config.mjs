/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "@tiptap/react",
      "@tiptap/starter-kit",
      "@tiptap/extension-link",
      "@tiptap/extension-image",
      "recharts",
      "xlsx",
    ],
  },
  images: {
    unoptimized: true,
    dangerouslyAllowSVG: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'images.techpivo.com' },
      { protocol: 'https', hostname: '**.theverge.com' },
      { protocol: 'https', hostname: '**.techcrunch.com' },
      { protocol: 'https', hostname: '**.wired.com' },
      { protocol: 'https', hostname: '**.engadget.com' },
      { protocol: 'https', hostname: '**.arstechnica.net' },
      { protocol: 'https', hostname: '**.arstechnica.com' },
      { protocol: 'https', hostname: '**.cnet.com' },
      { protocol: 'https', hostname: '**.zdnet.com' },
      { protocol: 'https', hostname: '**.gizmodo.com' },
      { protocol: 'https', hostname: '**.techradar.com' },
      { protocol: 'https', hostname: '**.mashable.com' },
      { protocol: 'https', hostname: '**.tomsguide.com' },
      { protocol: 'https', hostname: '**.technologyreview.com' },
      { protocol: 'https', hostname: '**.venturebeat.com' },
      { protocol: 'https', hostname: '**.bleepingcomputer.com' },
      { protocol: 'https', hostname: '**.securityweek.com' },
      { protocol: 'https', hostname: '**.krebsonsecurity.com' },
      { protocol: 'https', hostname: '**.threatpost.com' },
      { protocol: 'https', hostname: '**.9to5mac.com' },
      { protocol: 'https', hostname: '**.9to5google.com' },
      { protocol: 'https', hostname: '**.androidauthority.com' },
      { protocol: 'https', hostname: '**.macrumors.com' },
      { protocol: 'https', hostname: '**.appleinsider.com' },
      { protocol: 'https', hostname: '**.gsmarena.com' },
      { protocol: 'https', hostname: '**.pcmag.com' },
      { protocol: 'https', hostname: '**.tomshardware.com' },
      { protocol: 'https', hostname: '**.dev.to' },
      { protocol: 'https', hostname: '**.github.blog' },
      { protocol: 'https', hostname: '**.stackoverflow.blog' },
      { protocol: 'https', hostname: '**.hnrss.org' },
      { protocol: 'https', hostname: '**.freecodecamp.org' },
      { protocol: 'https', hostname: '**.smashingmagazine.com' },
      { protocol: 'https', hostname: '**.css-tricks.com' },
      { protocol: 'https', hostname: 'web.dev' },
      { protocol: 'https', hostname: '**.howtogeek.com' },
      { protocol: 'https', hostname: '**.makeuseof.com' },
      { protocol: 'https', hostname: '**.fastcompany.com' },
      { protocol: 'https', hostname: '**.theregister.com' },
      { protocol: 'https', hostname: '**.aws.amazon.com' },
      { protocol: 'https', hostname: 'blog.cloudflare.com' },
      { protocol: 'https', hostname: '**.nytimes.com' },
      { protocol: 'https', hostname: '**.pcworld.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'images.pexels.com' },
      { protocol: 'https', hostname: '**.pexels.com' },
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: '**.supabase.storage' },
      { protocol: 'https', hostname: '**' },
    ],
  },
  // Disable Google Fonts optimization. Fonts are self-hosted via CSS
  // variables in globals.css.
  optimizeFonts: false,
  // Skip type-checking during build (verified locally via tsc)
  // to stay within free-tier build-worker memory.
  typescript: {
    ignoreBuildErrors: true,
  },
  async headers() {
    const securityHeaders = [
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=(), interest-cohort=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
    ]
    return [
      // Long-lived cache for versioned/fingerprinted static assets.
      // (Fixes "Use efficient cache lifetimes" on PageSpeed: without this,
      // shared caches revalidate every static file on each visit.)
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      // Site icons / manifest / OG image / logos change rarely; a day of edge
    // caching with stale-while-revalidate keeps them fresh without
    // re-downloading on every visit. (Exact paths — no regex pitfalls.)
    ...[
      '/og-home.png',
      '/icon.png',
      '/icon-192.png',
      '/icon.svg',
      '/favicon.ico',
      '/logo.svg',
      '/logo-light.svg',
      '/manifest.json',
      '/badge.png',
      '/badge-72.png',
      '/llms.txt',
      '/robots.txt',
    ].map((source) => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
      ],
    })),
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' https://*.googletagmanager.com https://va.vercel-scripts.com https://*.posthog.com https://pagead2.googlesyndication.com https://*.google.com https://*.adtrafficquality.google https://challenges.cloudflare.com",
              "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.posthog.com https://*.supabase.co wss://*.supabase.co https://vitals.vercel-insights.com https://pagead2.googlesyndication.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google https://googleads.g.doubleclick.net",
              "img-src 'self' data: https: blob:",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "frame-src 'self' https://*.googletagmanager.com https://googleads.g.doubleclick.net https://*.google.com https://*.adtrafficquality.google https://www.youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com",
              "upgrade-insecure-requests",
            ].join('; '),
          },
          ...securityHeaders,
        ],
      },
    ]
  },
};

export default nextConfig;
