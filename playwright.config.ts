import { defineConfig } from '@playwright/test';

const publicado = process.env.SITE_PUBLICADO;
export default defineConfig({
  testDir: 'testes/e2e', workers: 1, timeout: 60000, reporter: 'list',
  use: { baseURL: 'http://localhost:4173/controle-financeiro-familiar/', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 390, height: 844 }, hasTouch: true },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }, { name: 'iphone', use: { browserName: 'webkit', isMobile: true }, testMatch: /uso\.spec/ }],
  webServer: publicado ? undefined : [
    { command: 'node scripts/servidor-local.mjs', port: 54321, reuseExistingServer: !process.env.CI },
    { command: 'npx vite build --mode teste && npx vite preview --port 4173 --strictPort', port: 4173, timeout: 120000, reuseExistingServer: !process.env.CI },
  ],
});
