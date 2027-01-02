import { defineConfig, devices } from '@playwright/test';

/** El proyecto completo, armado como en producción. `SITIO` y `PANEL`: dónde está. Primero el flujo, que crea lo que después se recorre. */
// Lo que guarda la app en el teléfono se prueba aparte (`app.spec.ts`): en lo demás, cada petición llega al sitio
const base = { serviceWorkers: 'block', locale: 'es-CO', timezoneId: 'America/Bogota', trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions: { executablePath: process.env.NAVEGADOR || undefined } } as const;
export default defineConfig({
  testDir: '.', outputDir: 'resultado', timeout: 60_000, expect: { timeout: 15_000 }, forbidOnly: !!process.env.CI, workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  projects: [
    { name: 'flujo', testMatch: ['flujo.spec.ts', 'capacitaciones.spec.ts', 'juntos.spec.ts', 'equipo.spec.ts', 'listas.spec.ts', 'carga.spec.ts', 'asistente.spec.ts', 'soporte.spec.ts'], use: { ...base, ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'computador', testMatch: ['paginas.spec.ts', 'adelanto.spec.ts'], dependencies: ['flujo'], use: { ...base, ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'celular', testMatch: ['paginas.spec.ts', 'adelanto.spec.ts', 'app.spec.ts'], dependencies: ['flujo'], use: { ...base, ...devices['Pixel 7'] } },
  ],
});
