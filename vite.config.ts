import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    // The demo services simulate 300-600ms latency and seed a large store;
    // the default 5s is too tight for the heaviest tests under parallel
    // coverage instrumentation. beforeAll hooks warm up lazy route modules.
    testTimeout: 15_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**'],
      exclude: [
        'src/**/*.test.*',
        'src/main.tsx',
        'src/test/**',
        'src/**/*.d.ts',
      ],
      thresholds: {
        // Ratchet just below the current baseline (67.6 / 56.4 / 54.4 / 68.3)
        // so coverage regressions fail CI; raise alongside coverage pushes.
        statements: 66,
        branches: 55,
        functions: 53,
        lines: 67,
      },
    },
  },
})
