import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Date helpers use local getters: pin the Brazilian time zone so the
    // suite proves the calendar day never shifts.
    env: { TZ: 'America/Sao_Paulo' },
  },
});
