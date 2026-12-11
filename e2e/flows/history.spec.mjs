import { expect, test } from '@playwright/test';
import { createCongregation, joinWithInvite, openDrawerItem, pickDate, uniqueSuffix, visibleText } from '../helpers.mjs';

test('History filters by date and type, edits, removes executions and services, marks items, and hides controls from readers', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Histórico',
    congregationName: `Comum Histórico ${suffix}`,
    email: `historico-${suffix}@example.com`,
  });

  await pickDate(page, 'service-date', '2026-12-04');
  await page.getByTestId('service-type-trigger').click();
  await page.getByTestId('service-type-official').click();
  await page.getByTestId('position-trigger').click();
  await page.getByTestId('position-hymn_1').click();
  await page.getByTestId('song-input').fill('12');
  await page.getByTestId('submit-performance').click();
  await expect(page.getByTestId('song-input')).toHaveValue('');

  await pickDate(page, 'service-date', '2026-12-11');
  await page.getByTestId('service-type-trigger').click();
  await page.getByTestId('service-type-youth').click();
  await page.getByTestId('song-input').fill('34');
  await page.getByTestId('submit-performance').click();
  await expect(page.getByTestId('song-input')).toHaveValue('');

  await openDrawerItem(page, 'drawer-history');
  // Navigating from the drawer moves focus to the new route heading on web.
  await expect.poll(() => page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement && active.hasAttribute('data-route-heading')
      ? active.textContent
      : null;
  })).toContain('Histórico');
  await pickDate(page, 'history-date', '2026-12-04');
  await expect(page.getByText('04/12', { exact: true })).toBeVisible();
  await expect(page.getByText('11/12', { exact: true })).toHaveCount(0);
  await page.getByTestId('history-date-clear').click();
  await page.getByTestId('history-service-type-youth').click();
  await expect(page.getByText('11/12', { exact: true })).toBeVisible();
  await expect(page.getByText('04/12', { exact: true })).toHaveCount(0);
  await page.getByTestId('history-service-type-all').click();

  await pickDate(page, 'history-date', '2026-12-04');
  await page.locator('[data-testid^="history-edit-"]').click();
  await expect(page.getByTestId('history-edit-sheet')).toBeVisible();
  await page.getByTestId('history-edit-number').fill('13');
  await page.getByTestId('history-edit-save').click();
  await expect(page.locator('[data-testid^="history-performance-"]').getByText('13', { exact: true })).toBeVisible();
  await expect(visibleText(page, 'Execução corrigida.')).toBeVisible();

  await page.locator('[data-testid^="history-rehearsal-"]').click();
  await expect(page.getByTestId('history-rehearsal-sheet')).toBeVisible();
  await page.getByTestId('history-rehearsal-reason').fill('Refazer o refrão');
  await page.getByTestId('history-rehearsal-save').click();
  await expect(visibleText(page, '13 marcado para ensaio.')).toBeVisible();

  await pickDate(page, 'history-date', '2026-12-11');
  await page.locator('[data-testid^="history-remove-"]').click();
  await expect(visibleText(page, 'Execução removida.')).toBeVisible();
  await expect(page.getByText('34', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Removido')).toHaveCount(0);
  await expect(page.getByText('Restaurar')).toHaveCount(0);

  await page.locator('[data-testid^="history-service-remove-"]').click();
  await expect(page.getByTestId('history-service-remove-sheet')).toBeVisible();
  await page.getByTestId('history-service-confirm-remove').click();
  await expect(visibleText(page, 'Culto removido.')).toBeVisible();
  await expect(page.getByText('11/12', { exact: true })).toHaveCount(0);
  await page.getByTestId('history-date-clear').click();

  const context = await browser.newContext();
  const reader = await context.newPage();
  await joinWithInvite(reader, page, { role: 'read', name: 'Leitor Histórico' });
  await expect(reader.getByText('Leitor Histórico · Leitura')).toBeVisible();
  await expect(reader.locator('[data-testid^="history-performance-"]').getByText('13', { exact: true })).toBeVisible();
  await expect(reader.locator('[data-testid^="history-edit-"]')).toHaveCount(0);
  await expect(reader.locator('[data-testid^="history-remove-"]')).toHaveCount(0);
  await expect(reader.locator('[data-testid^="history-rehearsal-"]')).toHaveCount(0);
  await expect(reader.locator('[data-testid^="history-service-remove-"]')).toHaveCount(0);
  await expect(reader.getByText('Removido')).toHaveCount(0);
  await expect(reader.getByText('Restaurar')).toHaveCount(0);
  await context.close();
});
