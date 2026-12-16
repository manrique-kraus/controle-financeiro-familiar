import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['testes/unidade/**/*.test.{ts,tsx}', 'testes/integracao/**/*.test.ts'], environment: 'jsdom', testTimeout: 60000, hookTimeout: 120000 } });
