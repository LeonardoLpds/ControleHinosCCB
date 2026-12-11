import { expect, test } from '@playwright/test';
import { createCongregation, openDrawerItem, pickDate, uniqueSuffix } from '../helpers.mjs';

test('A lost response keeps the draft and retries the original context without duplicating', async ({ page }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Retry',
    congregationName: `Comum Retry ${suffix}`,
    email: `retry-${suffix}@example.com`,
  });

  const requests = [];
  await page.route('**/rest/v1/rpc/append_performance', async (route) => {
    requests.push(route.request().postDataJSON());
    const response = await route.fetch();
    if (requests.length === 1) await route.abort('failed');
    else await route.fulfill({ response });
  });

  await pickDate(page, 'service-date', '2026-12-04');
  await page.getByTestId('service-type-trigger').click();
  await page.getByTestId('service-type-official').click();
  await page.getByTestId('position-trigger').click();
  await page.getByTestId('position-hymn_1').click();
  await page.getByTestId('song-input').fill('12');
  await page.getByTestId('submit-performance').click();
  await expect(page.getByText('Rascunho pendente: 12 · Culto Oficial em 04/12/2026 · Hino 1')).toBeVisible();
  // The server saved the row before the response was lost; wait for realtime
  // so the retry deterministically takes the replace-in-place path.
  await expect(page.getByTestId('neste-culto-last')).toContainText('12');

  // Change the screen context: the retry must still send the original draft.
  const updates = [];
  await page.route('**/rest/v1/rpc/update_performance', async (route) => {
    updates.push(route.request().postDataJSON());
    await route.continue();
  });
  await pickDate(page, 'service-date', '2026-12-11');
  await page.getByTestId('service-type-trigger').click();
  await page.getByTestId('service-type-youth').click();
  await page.getByTestId('position-trigger').click();
  await page.getByTestId('position-closing').click();
  await page.getByTestId('retry-performance').click();
  await expect(page.getByTestId('song-input')).toHaveValue('');
  await expect(page.getByText(/Rascunho pendente/)).toHaveCount(0);

  expect(requests).toEqual([
    { target_date: '2026-12-04', target_type: 'official', song_kind: 'hymn', song_number: 12, liturgical_position: 'hymn_1', submission_id: expect.any(String) },
  ]);
  expect(updates).toEqual([
    { target_id: expect.any(String), song_kind: 'hymn', song_number: 12, liturgical_position: 'hymn_1' },
  ]);

  await openDrawerItem(page, 'drawer-history');
  await pickDate(page, 'history-date', '2026-12-04');
  await expect(page.locator('[data-testid^="history-performance-"]').getByText('12', { exact: true })).toHaveCount(1);
});
