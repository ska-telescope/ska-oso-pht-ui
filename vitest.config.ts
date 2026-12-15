import path from 'path';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'happy-dom',
    include: ['**/*.test.tsx'],
    setupFiles: ['src/setupTests.ts'],
    // The page tests that type into a whole form take about 2s with coverage on, and CI runners
    // can be several times slower, so the 5s default fails them at random
    testTimeout: 15000,

    includeTaskLocation: true,
    reporters: ['junit', 'default'],
    outputFile: {
      junit: 'build/reports/unit-tests.xml'
    },
    server: {
      deps: {
        inline: ['@mui/material']
      }
    },
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['cobertura', 'text', 'json', 'html', 'lcov'],
      reportsDirectory: 'build/reports',
      include: ['src/{components,pages,utils,services}/**/*.tsx'],
      exclude: [
        '**/node_modules/**',
        'src/components/app/App.tsx',
        'src/services/theme/theme.tsx',
        'src/services/api/getSubArrayData/getSubArrayData.tsx',
        'src/utils/storage',
        'src/utils/types'
      ]
    },
    exclude: [...configDefaults.exclude, 'shared/*']
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@api': path.resolve(__dirname, './src/api'),
      '@assets': path.resolve(__dirname, './src/assets'),
      '@components': path.resolve(__dirname, './src/components'),
      '@pages': path.resolve(__dirname, './src/pages'),
      '@services': path.resolve(__dirname, './src/services'),
      '@utils': path.resolve(__dirname, './src/utils')
    }
  }
});
