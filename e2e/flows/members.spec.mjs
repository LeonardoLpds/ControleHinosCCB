import { expect, test } from '@playwright/test';
import { closeSheet, createCongregation, joinWithInvite, openDrawerItem, uniqueSuffix, visibleText } from '../helpers.mjs';

test('Reader role is redirected away from Quick Launch', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin RBAC',
    congregationName: `Comum RBAC ${suffix}`,
    email: `rbac-${suffix}@example.com`,
  });

  const context = await browser.newContext();
  const reader = await context.newPage();
  await joinWithInvite(reader, page, { role: 'read', name: 'Leitora RBAC' });
  await expect(reader).toHaveURL(/\/history$/);

  await reader.goto('/launch');
  await expect(reader).toHaveURL(/\/history$/);
  await expect(reader.getByTestId('song-input')).toHaveCount(0);
  await expect(reader.getByTestId('service-type-trigger')).toHaveCount(0);
  await expect(reader.getByTestId('submit-performance')).toHaveCount(0);
  await context.close();
});

test('Access requests are approved in Members, the last admin cannot leave, and the promoted member can', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Chefe',
    congregationName: `Comum Acesso ${suffix}`,
    email: `acesso-${suffix}@example.com`,
  });

  const context = await browser.newContext();
  const member = await context.newPage();
  await joinWithInvite(member, page, { role: 'read', name: 'Membro Pedinte' });

  await openDrawerItem(member, 'drawer-request-access');
  await expect(member.getByTestId('access-request-sheet')).toBeVisible();
  await member.getByTestId('access-request-option-admin').click();
  await expect(member.getByText('Solicitação de Admin enviada ao Admin.')).toBeVisible();
  await closeSheet(member, 'access-request-sheet');

  await page.reload();
  await openDrawerItem(page, 'drawer-leave');
  await expect(page).toHaveURL(/\/launch$/);

  await page.reload();
  await openDrawerItem(page, 'drawer-members');
  await page.getByRole('button', { name: /Membro Pedinte/ }).click();
  await expect(page.getByTestId('member-sheet')).toBeVisible();
  await expect(page.getByText('Solicitação · Admin')).toBeVisible();
  await page.locator('[data-testid^="access-approve-"]').click();
  await expect(visibleText(page, 'Solicitação aprovada.')).toBeVisible();

  await member.reload();
  await expect(member.getByText('Membro Pedinte · Admin')).toBeVisible();
  await openDrawerItem(member, 'drawer-leave');
  await expect(member.getByTestId('initial-name-input')).toBeVisible();
  await context.close();
});
