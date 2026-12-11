import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

/**
 * End-to-end coverage for the UX V2 pilot (#9-#17) against local Supabase.
 * Every flow goes through the real UI. Mailpit (started by `supabase start`)
 * supplies the confirmation links the app would send by e-mail. The only
 * database fixture is the shared congregation inserted by
 * scripts/verify-local-e2e.mjs plus the role promotion in the concurrency test,
 * which the UI cannot produce cheaply without an admin invite.
 */

const congregationId = 'f1000000-0000-0000-0000-000000000001';
const fixtureCongregation = 'Comum de Verificação';
const mailpit = 'http://127.0.0.1:54324';

const uniqueSuffix = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function openApp(page) {
  await page.goto('/');
  await expect(page.getByTestId('initial-name-input')).toBeVisible();
}

async function enterCongregation(page, { name, congregation }) {
  await page.getByTestId('initial-name-input').fill(name);
  await page.getByTestId('initial-congregation-input').fill(congregation);
  await page.getByTestId('initial-enter-button').click();
}

async function createCongregation(page, { memberName, congregationName, email }) {
  await openApp(page);
  await enterCongregation(page, { name: memberName, congregation: congregationName });
  await expect(page.getByText(`A paz de Deus, ${memberName}. Você é o primeiro a entrar na ${congregationName}.`)).toBeVisible();
  await page.getByTestId('create-congregation-email-input').fill(email);
  await page.getByTestId('create-congregation-submit').click();
  await expect(page.getByTestId('service-type-trigger')).toBeVisible();
}

async function openDrawerItem(page, testId) {
  await page.getByTestId('open-drawer').click();
  await page.getByTestId(testId).click();
}

/** Global session messages render on every mounted drawer screen; keep only the visible one. */
function visibleText(page, text) {
  return page.getByText(text).filter({ visible: true });
}

async function closeSheet(page, sheetTestId) {
  await page.getByTestId(sheetTestId).getByText('Fechar', { exact: true }).click();
  await expect(page.getByTestId(sheetTestId)).toHaveCount(0);
}

const monthNames = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Picks an ISO day in a DateField: calendar dialog on desktop, native input on mobile. */
async function pickDate(page, testId, iso) {
  const trigger = page.getByTestId(testId);
  await trigger.click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  const [year, month] = iso.split('-').map(Number);
  const wanted = year * 12 + month;
  for (let attempt = 0; attempt < 36; attempt += 1) {
    const caption = (await dialog.getByRole('status').first().innerText()).toLowerCase().replace(' de ', ' ');
    const [monthName, yearText] = caption.split(/\s+/);
    const monthIndex = monthNames.indexOf(monthName);
    expect(monthIndex, `month in "${caption}"`).toBeGreaterThanOrEqual(0);
    const shown = Number(yearText) * 12 + monthIndex + 1;
    if (shown === wanted) break;
    await dialog.getByRole('button', { name: shown < wanted ? 'Ir para o próximo mês' : 'Ir para o mês anterior' }).click();
  }
  await dialog.locator(`[data-day="${iso}"] button`).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const [day, monthNumber] = [iso.slice(8, 10), iso.slice(5, 7)];
  await expect(trigger).toContainText(`${day}/${monthNumber}/${iso.slice(0, 4)}`);
}

async function issueInvite(page, role) {
  await openDrawerItem(page, 'drawer-invite');
  await expect(page.getByTestId('invite-sheet')).toBeVisible();
  await page.getByTestId(`invite-option-${role}`).click();
  const code = (await page.getByTestId('invite-issued-code').innerText()).trim();
  expect(code).toMatch(/^[0-9a-f]{48}$/);
  await expect(page.getByTestId('invite-issued-link')).toHaveText(`?invite=${code}`);
  await closeSheet(page, 'invite-sheet');
  return code;
}

async function redeemInvite(page, { code, name }) {
  await page.goto(`/?invite=${code}`);
  await expect(page.getByTestId('redeem-invite-sheet')).toBeVisible();
  await expect(page.getByTestId('redeem-invite-code')).toHaveValue(code);
  // A deep link auto-accepts once the name is informed.
  await page.getByTestId('redeem-invite-name').fill(name);
  await expect(page.getByTestId('redeem-invite-sheet')).toHaveCount(0);
}

const destinationForRole = { read: /\/history$/, write: /\/launch$/, admin: /\/launch$/ };

/** Issues a real admin invite and redeems it in the given fresh page. */
async function joinWithInvite(page, adminPage, { role, name }) {
  const code = await issueInvite(adminPage, role);
  await redeemInvite(page, { code, name });
  await expect(page).toHaveURL(destinationForRole[role]);
  return code;
}

async function mailTo(request, address) {
  const list = await (await request.get(`${mailpit}/api/v1/messages`)).json();
  const message = list.messages.find((item) => item.To.some((to) => to.Address === address));
  expect(message, `mail sent to ${address}`).toBeTruthy();
  return (await request.get(`${mailpit}/api/v1/message/${message.ID}`)).json();
}

function confirmationLink(mail) {
  const match = mail.Text.match(/https?:\/\/[^\s)]+\/auth\/v1\/verify[^\s)]+/);
  expect(match, 'confirmation link in the mail').toBeTruthy();
  return match[0];
}

test('Tela 1 suggests the congregation, joins by exact and normalized name, and opens creation for an unknown one', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('initial-name-input').fill('Leitora E2E');
  await page.getByTestId('initial-congregation-input').fill('Comum de Ver');
  const suggestion = page.getByTestId(`congregation-suggestion-${congregationId}`);
  await expect(suggestion).toBeVisible();
  await expect(suggestion).toContainText(fixtureCongregation);
  await suggestion.click();
  await expect(page.getByTestId('initial-congregation-input')).toHaveValue(fixtureCongregation);

  await page.getByTestId('initial-enter-button').click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByText('Leitora E2E · Leitura')).toBeVisible();
  await expect(page.getByText('Entrada confirmada com acesso de leitura.')).toBeVisible();

  await openDrawerItem(page, 'drawer-leave');
  await expect(page.getByTestId('initial-name-input')).toBeVisible();

  // The exact match normalizes case and accents, so this joins the same Comum.
  await page.getByTestId('initial-name-input').fill('Leitora Normalizada');
  await page.getByTestId('initial-congregation-input').fill('comum de verificacao');
  await page.getByTestId('initial-enter-button').click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByText('Leitora Normalizada · Leitura')).toBeVisible();

  await openDrawerItem(page, 'drawer-leave');
  await expect(page.getByTestId('initial-name-input')).toBeVisible();

  // An unknown name opens Tela 2 with the typed values preserved.
  const unknown = `Comum Inexistente ${uniqueSuffix()}`;
  await page.getByTestId('initial-name-input').fill('Novo Admin');
  await page.getByTestId('initial-congregation-input').fill(unknown);
  await page.getByTestId('initial-enter-button').click();
  await expect(page).toHaveURL(/\/create-congregation\?/);
  await expect(page.getByText(`A paz de Deus, Novo Admin. Você é o primeiro a entrar na ${unknown}.`)).toBeVisible();
  await expect(page.getByTestId('create-congregation-email-input')).toBeVisible();

  await page.getByTestId('create-congregation-back').click();
  await expect(page.getByTestId('initial-name-input')).toHaveValue('Novo Admin');
});

test('First user creates a congregation with only an e-mail and lands on Quick Launch', async ({ page }) => {
  const congregationName = `Comum Nova ${uniqueSuffix()}`;
  const email = `admin-${uniqueSuffix()}@example.com`;

  await openApp(page);
  await enterCongregation(page, { name: 'Admin Nova', congregation: congregationName });
  await expect(page).toHaveURL(/\/create-congregation\?/);
  await expect(page.getByText('Como primeiro usuário você terá acesso total.')).toBeVisible();

  // City is optional: Tela 2 has no city field and the creation still succeeds.
  await page.getByTestId('create-congregation-email-input').fill(email);
  await page.getByTestId('create-congregation-submit').click();
  await expect(page).toHaveURL(/\/launch$/);
  await expect(page.getByText('Admin Nova · Admin')).toBeVisible();
  await expect(page.getByText(congregationName).first()).toBeVisible();
});

test('Quick Launch validates song ranges, advances the position and marks the last execution for rehearsal', async ({ page }) => {
  const suffix = uniqueSuffix();
  await createCongregation(page, {
    memberName: 'Admin Launch',
    congregationName: `Comum Launch ${suffix}`,
    email: `launch-${suffix}@example.com`,
  });
  await pickDate(page, 'service-date', '2026-12-04');

  await page.getByTestId('service-type-trigger').click();
  await expect(page.getByTestId('service-type-sheet')).toBeVisible();
  for (const type of ['official', 'youth', 'communion']) {
    await expect(page.getByTestId(`service-type-${type}`)).toBeVisible();
  }
  await page.getByTestId('service-type-youth').click();
  await expect(page.getByTestId('service-type-sheet')).toBeHidden();
  await expect(page.getByTestId('service-type-trigger')).toContainText('Reunião de Jovens e Menores');

  const songInput = page.getByTestId('song-input');
  await expect(page.getByTestId('mark-rehearsal-button')).toHaveCount(0);
  await songInput.fill('481');
  await expect(page.getByTestId('submit-performance')).toBeDisabled();
  await expect(page.getByTestId('song-validation-error')).toHaveCount(0);
  await expect(songInput).toHaveValue('481');
  await expect(songInput).toBeFocused();

  await page.getByTestId('song-kind-chorus').click();
  await songInput.fill('7');
  await expect(page.getByTestId('submit-performance')).toBeDisabled();
  await expect(page.getByTestId('song-validation-error')).toHaveCount(0);

  await songInput.fill('3');
  await expect(page.getByTestId('submit-performance')).toBeEnabled();
  await page.getByTestId('submit-performance').click();
  await expect(songInput).toHaveValue('');
  await expect(songInput).toBeFocused();
  // The focus stays for the hardware keyboard, but the virtual keyboard must not open.
  await expect(songInput).toHaveAttribute('inputmode', 'none');
  await expect(page.getByTestId('position-trigger')).toContainText('Hino 1');

  await page.getByTestId('song-kind-hymn').click();
  await songInput.fill('480');
  await page.getByTestId('submit-performance').click();
  await expect(page.getByTestId('position-trigger')).toContainText('Hino 2');

  await expect(page.getByTestId('mark-rehearsal-button')).toContainText('MARCAR PARA ENSAIAR');
  await page.getByTestId('mark-rehearsal-button').click();
  await page.getByTestId('rehearsal-save-button').click();
  await expect(page.getByTestId('rehearsal-error')).toHaveText('Informe o motivo do ensaio.');
  await page.getByTestId('rehearsal-reason-input').fill('Ritmo lento na segunda estrofe');
  await page.getByTestId('rehearsal-save-button').click();
  await expect(page.getByTestId('rehearsal-sheet')).toBeHidden();
});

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

test('Drawer sits on the left, overlays on mobile, stays permanent on desktop, closes after navigation and Escape returns focus', async ({ page }) => {
  const drawerX = async (testId) => (await page.getByTestId(testId).boundingBox())?.x ?? null;

  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await enterCongregation(page, { name: 'Drawer Responsivo', congregation: fixtureCongregation });
  await expect(page).toHaveURL(/\/history$/);

  // Mobile: the drawer opens from the left edge and closes after navigating.
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX('drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  await page.getByTestId('drawer-rehearsal').click();
  await expect(page).toHaveURL(/\/rehearsal$/);
  await expect.poll(async () => (await drawerX('drawer-history')) ?? 0).toBeLessThan(0);

  // Escape closes and returns focus to the trigger on web.
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX('drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-drawer')).toBeFocused();
  await expect.poll(async () => (await drawerX('drawer-history')) ?? 0).toBeLessThan(0);

  // Medium keeps the overlay drawer.
  await page.setViewportSize({ width: 768, height: 900 });
  await expect.poll(async () => (await drawerX('drawer-history')) ?? 0).toBeLessThan(0);
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX('drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');

  // Expanded: persistent sidebar without opening it, still on the left.
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => (await drawerX('drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);

  // Every entry for the reader role survives at both ends of the width range.
  const readerEntries = ['drawer-history', 'drawer-rehearsal', 'drawer-analytics', 'drawer-request-access', 'drawer-account', 'drawer-leave'];
  for (const testId of readerEntries) await expect(page.getByTestId(testId)).toHaveCount(1);
  await expect(page.getByTestId('drawer-launch')).toHaveCount(0);
  await expect(page.getByTestId('drawer-members')).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX('drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  for (const testId of readerEntries) await expect(page.getByTestId(testId)).toHaveCount(1);
});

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
