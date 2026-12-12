import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { congregationId, enterCongregation, fixtureCongregation, openApp, pickDate } from '../helpers.mjs';

test('Two writable sessions append concurrently with unique ordered performances', async ({ browser }) => {
  // Every run starts from an empty service so the concurrent append race is
  // exercised again instead of taking the replace-in-place path left by the
  // previous run.
  execFileSync('npx', ['--yes', 'supabase', 'db', 'query',
    `delete from public.performances where service_id in (select id from public.services where congregation_id = '${congregationId}' and service_date = '2026-12-05' and service_type = 'official')`], { stdio: 'ignore' });

  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  const first = await firstContext.newPage();
  const second = await secondContext.newPage();

  for (const [page, name] of [[first, 'Concorrente A'], [second, 'Concorrente B']]) {
    await openApp(page);
    await enterCongregation(page, { name, congregation: fixtureCongregation });
    await expect(page).toHaveURL(/\/history$/);
  }
  // Fixture: the local workflow has no admin inbox to promote through the UI.
  execFileSync('npx', ['--yes', 'supabase', 'db', 'query',
    `update public.memberships set role = 'write' where congregation_id = '${congregationId}'`], { stdio: 'ignore' });
  await Promise.all([first.reload(), second.reload()]);

  for (const page of [first, second]) {
    await expect(page.getByText(/· Escrita/)).toBeVisible();
    // Navigate by URL: this test covers concurrent writes, not the drawer.
    await page.goto('/launch');
    await expect(page.getByTestId('service-type-trigger')).toBeVisible();
  }
  for (const [page, song, position] of [[first, '31', 'hymn_1'], [second, '32', 'hymn_2']]) {
    await pickDate(page, 'service-date', '2026-12-05');
    await page.getByTestId('service-type-trigger').click();
    await page.getByTestId('service-type-official').click();
    await page.getByTestId('position-trigger').click();
    await page.getByTestId(`position-${position}`).click();
    await page.getByTestId('song-input').fill(song);
  }
  await Promise.all([first.getByTestId('submit-performance').click(), second.getByTestId('submit-performance').click()]);
  for (const page of [first, second]) {
    await expect(page.getByTestId('song-input')).toHaveValue('');
  }

  for (const page of [first, second]) {
    // A fresh navigation reads both committed rows from the server: the
    // assertion must not depend on Realtime between two accounts, which
    // docs/PILOT.md leaves outside the pilot.
    await page.goto('/history');
    await pickDate(page, 'history-date', '2026-12-05');
    const rows = page.locator('[data-testid^="history-performance-"]');
    await expect(rows).toHaveCount(2);
    // The rows render in ordinal order: the concurrent appends must not duplicate or reorder.
    await expect(rows.nth(0)).toContainText('31');
    await expect(rows.nth(1)).toContainText('32');
    await expect(page.getByText('Posição 1', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Posição 2', { exact: true })).toHaveCount(1);
  }
  await firstContext.close();
  await secondContext.close();
});
