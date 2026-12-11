import { expect, test } from '@playwright/test';
import { confirmationLink, createCongregation, mailTo, openDrawerItem, uniqueSuffix } from '../helpers.mjs';

test('Account link lets a fresh context sign in with the saved e-mail and password', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  const email = `conta-${suffix}@example.com`;
  const congregationName = `Comum Conta ${suffix}`;
  const password = 'senha-e2e-123';

  await createCongregation(page, { memberName: 'Admin Conta', congregationName, email });
  await openDrawerItem(page, 'drawer-account');
  await expect(page.getByTestId('account-link-sheet')).toBeVisible();
  // Google stays hidden while EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED is not 'true'.
  await expect(page.getByTestId('account-link-google')).toHaveCount(0);
  await page.getByTestId('account-link-email').fill(email);
  await page.getByTestId('account-link-password').fill(password);
  await page.getByTestId('drawer-account-link').click();
  await expect(page.getByText(/Confirme o e-mail/).first()).toBeVisible();

  // Confirm the change through the real e-mail link delivered to Mailpit.
  const mail = await mailTo(page.request, email);
  await page.goto(confirmationLink(mail));

  const context = await browser.newContext();
  const fresh = await context.newPage();
  await fresh.goto('/');
  await fresh.getByTestId('initial-have-account').click();
  await expect(fresh.getByTestId('sign-in-sheet')).toBeVisible();
  await expect(fresh.getByTestId('sign-in-google')).toHaveCount(0);
  await fresh.getByTestId('sign-in-email').fill(email);
  await fresh.getByTestId('sign-in-password').fill(password);
  await fresh.getByTestId('sign-in-submit').click();
  await expect(fresh).toHaveURL(/\/launch$/);
  await expect(fresh.getByText('Admin Conta · Admin')).toBeVisible();
  await expect(fresh.getByText(congregationName).first()).toBeVisible();
  await context.close();
});

test('Verified sign-in on another device recovers the membership by e-mail', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  const email = `recupera-${suffix}@example.com`;
  await createCongregation(page, {
    memberName: 'Admin Original',
    congregationName: `Comum Recuperação ${suffix}`,
    email,
  });

  // A different auth account with the same verified e-mail (another device).
  const context = await browser.newContext();
  const fresh = await context.newPage();
  await fresh.goto('/');
  await fresh.getByTestId('initial-have-account').click();
  await fresh.getByTestId('sign-in-mode-magic').click();
  await fresh.getByTestId('sign-in-email').fill(email);
  await fresh.getByTestId('sign-in-submit').click();
  await expect(fresh.getByText(/Link de acesso enviado/).first()).toBeVisible();

  const mail = await mailTo(fresh.request, email);
  await fresh.goto(confirmationLink(mail));
  await expect(fresh).toHaveURL(/\/launch$/);
  await expect(fresh.getByText('Admin Original · Admin')).toBeVisible();
  await context.close();
});
