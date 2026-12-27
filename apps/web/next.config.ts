import type { NextConfig } from 'next';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';
/** Almacenes de imágenes propios, separados por coma. Solo estas se optimizan. */
const IMAGE_HOSTS = process.env.IMAGE_HOSTS ?? 'pub-ee298766ae6f4d68afdadc96bb695e40.r2.dev';

// Marca de esta compilación. En el entorno, para que todos los procesos que compilan compartan la misma
const VERSION = (process.env.BUILD_STAMP ??= Date.now().toString(36));

export default {
  poweredByHeader: false,
  agentRules: false,
  env: { IMAGE_HOSTS, VERSION },
  images: { remotePatterns: IMAGE_HOSTS.split(',').map((hostname) => ({ protocol: 'https' as const, hostname })), formats: ['image/avif', 'image/webp'], minimumCacheTTL: 60 * 60 * 24 * 30 },
  experimental: { agentUpgrade: false, optimizePackageImports: ['@tabler/icons-react'] },
  // El navegador solo habla con este dominio: la cookie de sesión nunca cruza de sitio
  rewrites: async () => [{ source: '/api/:path*', destination: `${API}/:path*` }],
  // Dirección de la página anterior que cambió de lugar. /categoria, /producto, /terminos y /politica-privacidad siguen iguales
  redirects: async () => [{ source: '/preguntas-frecuentes', destination: '/#preguntas', permanent: true }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }],
    },
    { source: '/panel/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
  ],
} satisfies NextConfig;
