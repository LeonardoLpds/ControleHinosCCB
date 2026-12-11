import { execFileSync } from 'node:child_process';
import { expect } from '@playwright/test';

/**
 * End-to-end coverage for the UX V2 pilot (#9-#17) against local Supabase.
 * Every flow goes through the real UI. Mailpit (started by `supabase start`)
 * supplies the confirmation links the app would send by e-mail. The only
 * database fixture is the shared congregation inserted by
 * scripts/verify-local-e2e.mjs plus the role promotions that the UI cannot
 * produce cheaply without an admin invite.
 */

export const congregationId = 'f1000000-0000-0000-0000-000000000001';
export const fixtureCongregation = 'Comum de Verificação';
export const mailpit = 'http://127.0.0.1:54324';

export const uniqueSuffix = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export async function openApp(page) {
  await page.goto('/');
  await expect(page.getByTestId('initial-name-input')).toBeVisible();
}

export async function enterCongregation(page, { name, congregation = fixtureCongregation }) {
  await page.getByTestId('initial-name-input').fill(name);
  await page.getByTestId('initial-congregation-input').fill(congregation);
  await page.getByTestId('initial-enter-button').click();
}

export async function createCongregation(page, { memberName, congregationName, email }) {
  await openApp(page);
  await enterCongregation(page, { name: memberName, congregation: congregationName });
  await expect(page.getByText(`A paz de Deus, ${memberName}. Você é o primeiro a entrar na ${congregationName}.`)).toBeVisible();
  await page.getByTestId('create-congregation-email-input').fill(email);
  await page.getByTestId('create-congregation-submit').click();
  await expect(page.getByTestId('service-type-trigger')).toBeVisible();
}

export async function openDrawerItem(page, testId) {
  await page.getByTestId('open-drawer').click();
  await page.getByTestId(testId).click();
}

/** Global session messages render on every mounted drawer screen; keep only the visible one. */
export function visibleText(page, text) {
  return page.getByText(text).filter({ visible: true });
}

export async function closeSheet(page, sheetTestId) {
  await page.getByTestId(sheetTestId).getByText('Fechar', { exact: true }).click();
  await expect(page.getByTestId(sheetTestId)).toHaveCount(0);
}

const monthNames = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Picks an ISO day in a DateField: calendar dialog on desktop, native input on mobile. */
export async function pickDate(page, testId, iso) {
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

export async function issueInvite(page, role) {
  await openDrawerItem(page, 'drawer-invite');
  await expect(page.getByTestId('invite-sheet')).toBeVisible();
  await page.getByTestId(`invite-option-${role}`).click();
  const code = (await page.getByTestId('invite-issued-code').innerText()).trim();
  expect(code).toMatch(/^[0-9a-f]{48}$/);
  await expect(page.getByTestId('invite-issued-link')).toHaveText(`?invite=${code}`);
  await closeSheet(page, 'invite-sheet');
  return code;
}

export async function redeemInvite(page, { code, name }) {
  await page.goto(`/?invite=${code}`);
  await expect(page.getByTestId('redeem-invite-sheet')).toBeVisible();
  await expect(page.getByTestId('redeem-invite-code')).toHaveValue(code);
  // A deep link auto-accepts once the name is informed.
  await page.getByTestId('redeem-invite-name').fill(name);
  await expect(page.getByTestId('redeem-invite-sheet')).toHaveCount(0);
}

const destinationForRole = { read: /\/history$/, write: /\/launch$/, admin: /\/launch$/ };

/** Issues a real admin invite and redeems it in the given fresh page. */
export async function joinWithInvite(page, adminPage, { role, name }) {
  const code = await issueInvite(adminPage, role);
  await redeemInvite(page, { code, name });
  await expect(page).toHaveURL(destinationForRole[role]);
  return code;
}

export async function mailTo(request, address) {
  const list = await (await request.get(`${mailpit}/api/v1/messages`)).json();
  const message = list.messages.find((item) => item.To.some((to) => to.Address === address));
  expect(message, `mail sent to ${address}`).toBeTruthy();
  return (await request.get(`${mailpit}/api/v1/message/${message.ID}`)).json();
}

export function confirmationLink(mail) {
  const match = mail.Text.match(/https?:\/\/[^\s)]+\/auth\/v1\/verify[^\s)]+/);
  expect(match, 'confirmation link in the mail').toBeTruthy();
  return match[0];
}

export function promoteMember(displayName, role) {
  execFileSync('npx', ['--yes', 'supabase', 'db', 'query',
    `update public.memberships set role = '${role}' where congregation_id = '${congregationId}' and display_name = '${displayName}'`], { stdio: 'ignore' });
}

export const drawerX = async (page, testId) => (await page.getByTestId(testId).boundingBox())?.x ?? null;
