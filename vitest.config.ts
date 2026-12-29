import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify('dev'),
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
