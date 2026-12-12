import { expect, test } from '@playwright/test';
import { createCongregation, issueInvite, joinWithInvite, openApp, uniqueSuffix } from '../helpers.mjs';

test('Admin invite is redeemed in a fresh context and routes by the invited role', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Convite',
    congregationName: `Comum Convite ${suffix}`,
    email: `convite-${suffix}@example.com`,
  });

  // Deep link + admin role: the invite code comes from the URL.
  const adminContext = await browser.newContext();
  const adminInvited = await adminContext.newPage();
  await joinWithInvite(adminInvited, page, { role: 'admin', name: 'Convidado Admin' });
  await expect(adminInvited.getByText('Convidado Admin · Admin')).toBeVisible();
  await adminContext.close();

  // Manual redemption: the code is pasted into the sheet opened on Tela 1.
  const readContext = await browser.newContext();
  const readInvited = await readContext.newPage();
  const readCode = await issueInvite(page, 'read');
  await openApp(readInvited);
  await readInvited.getByTestId('initial-invite').click();
  await expect(readInvited.getByTestId('redeem-invite-sheet')).toBeVisible();
  await readInvited.getByTestId('redeem-invite-code').fill(readCode);
  await readInvited.getByTestId('redeem-invite-name').fill('Convidada Leitura');
  await readInvited.getByTestId('redeem-invite-submit').click();
  await expect(readInvited.getByTestId('redeem-invite-sheet')).toHaveCount(0);
  await expect(readInvited).toHaveURL(/\/history$/);
  await expect(readInvited.getByText('Convidada Leitura · Leitura')).toBeVisible();
  await readContext.close();
});

test('Invite deep link keeps the sheet without a name and joins once it is informed', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Deep Link',
    congregationName: `Comum Deep Link ${suffix}`,
    email: `deep-link-${suffix}@example.com`,
  });
  const code = await issueInvite(page, 'read');

  const context = await browser.newContext();
  const invited = await context.newPage();
  await invited.goto(`/?invite=${code}`);
  await expect(invited.getByTestId('redeem-invite-sheet')).toBeVisible();
  await expect(invited.getByTestId('redeem-invite-code')).toHaveValue(code);
  // Without a name the sheet stays open: the UX spec wants the member name.
  await expect(invited.getByTestId('redeem-invite-name')).toHaveValue('');
  await expect(invited).toHaveURL(new RegExp(`/\\?invite=${code}$`));

  await invited.getByTestId('redeem-invite-name').fill('Convidada Deep Link');
  await expect(invited.getByTestId('redeem-invite-sheet')).toHaveCount(0);
  await expect(invited).toHaveURL(/\/history$/);
  await expect(invited.getByText('Convidada Deep Link · Leitura')).toBeVisible();
  await context.close();
});
