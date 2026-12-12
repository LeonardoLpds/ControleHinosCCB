import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // jsdom has no native runtime: resolve React Native imports to
    // react-native-web so .tsx tests can mount real components.
    alias: { 'react-native': 'react-native-web', '@': new URL('./src', import.meta.url).pathname },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // Date helpers use local getters: pin the Brazilian time zone so the
    // suite proves the calendar day never shifts.
    env: { TZ: 'America/Sao_Paulo' },
  },
});
