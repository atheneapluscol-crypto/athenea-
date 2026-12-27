import type { NextConfig } from 'next';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';

export default {
  poweredByHeader: false,
  experimental: { optimizePackageImports: ['@tabler/icons-react'] },
  // El navegador solo habla con este dominio: la cookie de sesión nunca cruza de sitio
  rewrites: async () => [{ source: '/api/:path*', destination: `${API}/:path*` }],
  headers: async () => [
    {
      source: '/panel/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'no-referrer' },
      ],
    },
  ],
} satisfies NextConfig;
