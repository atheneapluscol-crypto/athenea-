import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';

// Marca de esta compilación. En el entorno, para que todos los procesos que compilan compartan la misma
const VERSION = (process.env.BUILD_STAMP ??= Date.now().toString(36));

export default {
  poweredByHeader: false,
  agentRules: false,
  env: { VERSION, SITE_URL: process.env.SITE_URL ?? 'http://localhost:3100' },
  // Las fotos ya vienen preparadas en varios tamaños: nada se convierte mientras alguien espera
  images: { unoptimized: true },
  // Las páginas ya hechas las guarda nuestra pieza: en memoria con tope, y las que existen de verdad también en disco.
  cacheHandler: fileURLToPath(new URL('./paginas.mjs', import.meta.url)), cacheMaxMemorySize: 0,
  experimental: { isrFlushToDisk: false, agentUpgrade: false, optimizePackageImports: ['@tabler/icons-react'] },
  // El navegador solo habla con este dominio: la cookie de sesión nunca cruza de sitio
  rewrites: async () => [{ source: '/api/:path*', destination: `${API}/:path*` }, { source: '/media/:path*', destination: `${API}/media/:path*` }],
  // Dirección de la página anterior que cambió de lugar. /categoria, /producto, /terminos y /politica-privacidad siguen iguales
  redirects: async () => [{ source: '/preguntas-frecuentes', destination: '/#preguntas', permanent: true }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        // Solo por conexión cifrada. Sin `includeSubDomains`: el dominio tiene otros usos, como el correo
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" },
      ],
    },
    // Se muestra siempre lo que ya se tiene; pasado un día, se pregunta detrás si cambió
    ...['/figuras/:path*', '/brand/:path*', '/app/:path*', '/icon.png'].map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=31536000' }] })),
    { source: '/panel/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
  ],
} satisfies NextConfig;
