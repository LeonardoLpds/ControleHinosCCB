import { expect, test } from '@playwright/test';
import { createCongregation, joinWithInvite, openDrawerItem, uniqueSuffix } from '../helpers.mjs';

test('Ensaio Mensal lets writers complete and reopen items and hides controls from readers', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Ensaio',
    congregationName: `Comum Ensaio ${suffix}`,
    email: `ensaio-${suffix}@example.com`,
  });

  await openDrawerItem(page, 'drawer-rehearsal');
  // The permanent desktop drawer also renders the "Ensaio Mensal" link.
  await expect(page.getByText('Ensaio Mensal').first()).toBeVisible();
  await page.getByTestId('rehearsal-add-button').click();
  await expect(page.getByTestId('rehearsal-add-sheet')).toBeVisible();
  await page.getByTestId('rehearsal-add-number').fill('25');
  await page.getByTestId('rehearsal-add-reason').fill('Entrada atrasada');
  await page.getByTestId('rehearsal-add-save').click();
  await expect(page.getByText('Entrada atrasada')).toBeVisible();

  await page.locator('[data-testid^="rehearsal-resolve-"]').click();
  await expect(page.getByText('25 concluído.')).toBeVisible();
  await page.locator('[data-testid^="rehearsal-reopen-"]').click();
  await expect(page.getByText('25 reaberto.')).toBeVisible();

  const context = await browser.newContext();
  const reader = await context.newPage();
  await joinWithInvite(reader, page, { role: 'read', name: 'Leitor Ensaio' });
  await openDrawerItem(reader, 'drawer-rehearsal');
  await expect(reader.getByText('Entrada atrasada')).toBeVisible();
  await expect(reader.getByTestId('rehearsal-add-button')).toHaveCount(0);
  await expect(reader.locator('[data-testid^="rehearsal-resolve-"]')).toHaveCount(0);
  await expect(reader.locator('[data-testid^="rehearsal-reopen-"]')).toHaveCount(0);
  await context.close();
});
