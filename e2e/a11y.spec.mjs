import { execFileSync } from 'node:child_process';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Accessibility sweep (Fase 5D) against local Supabase. The shared fixture
 * congregation comes from scripts/verify-local-e2e.mjs; role promotion uses
 * SQL because the local workflow has no admin inbox to promote through the UI.
 * Only serious and critical axe violations fail this slice; moderate and minor
 * findings are printed for the next one.
 */

const congregationId = 'f1000000-0000-0000-0000-000000000001';
const fixtureCongregation = 'Comum de Verificação';

const uniqueSuffix = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function openApp(page) {
  await page.goto('/');
  await expect(page.getByTestId('initial-name-input')).toBeVisible();
}

async function enterCongregation(page, { name, congregation = fixtureCongregation }) {
  await page.getByTestId('initial-name-input').fill(name);
  await page.getByTestId('initial-congregation-input').fill(congregation);
  await page.getByTestId('initial-enter-button').click();
}

function promoteMember(displayName, role) {
  execFileSync('npx', ['--yes', 'supabase', 'db', 'query',
    `update public.memberships set role = '${role}' where congregation_id = '${congregationId}' and display_name = '${displayName}'`], { stdio: 'ignore' });
}

/** Joins the fixture congregation and optionally promotes the fresh membership. */
async function joinAs(page, { role = 'read', prefix }) {
  const name = `${prefix} ${uniqueSuffix()}`;
  await openApp(page);
  await enterCongregation(page, { name });
  await expect(page).toHaveURL(/\/history$/);
  if (role !== 'read') {
    promoteMember(name, role);
    await page.reload();
    await expect(page.getByText(new RegExp(`· ${role === 'admin' ? 'Admin' : 'Escrita'}`))).toBeVisible();
  }
  return name;
}

function describeViolation(violation) {
  const nodes = violation.nodes
    .map((node) => `      ${node.target.join(' ')}\n        html: ${node.html}\n        ${node.failureSummary ?? ''}`)
    .join('\n');
  return `  [${violation.impact}] ${violation.id}: ${violation.help}\n${nodes}`;
}

/** Scans the current screen. Serious and critical violations fail; the rest are logged. */
async function expectAccessible(page, screen) {
  const results = await new AxeBuilder({ page }).analyze();
  const advisory = results.violations.filter((violation) => violation.impact !== 'critical' && violation.impact !== 'serious');
  const blocking = results.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious');
  if (advisory.length) {
    console.log(`${screen}: ${advisory.length} non-blocking axe violation(s):\n${advisory.map(describeViolation).join('\n')}`);
  }
  expect(
    blocking.map((violation) => ({ id: violation.id, impact: violation.impact })),
    `${screen} has serious/critical axe violations:\n${blocking.map(describeViolation).join('\n')}`,
  ).toEqual([]);
}

/** Presses Tab until the element with `testId` owns focus. */
async function tabTo(page, testId, maxPresses = 30) {
  const isFocused = () => page.getByTestId(testId).evaluate((element) => element === document.activeElement).catch(() => false);
  if (await isFocused()) return;
  for (let press = 0; press < maxPresses; press += 1) {
    await page.keyboard.press('Tab');
    if (await isFocused()) return;
  }
  throw new Error(`Tab did not reach ${testId} in ${maxPresses} presses`);
}

test('Entry screen has no serious or critical axe violations', async ({ page }) => {
  await openApp(page);
  await expectAccessible(page, 'Tela de entrada');
});

test('History has no serious or critical axe violations', async ({ page }) => {
  await joinAs(page, { prefix: 'A11y Histórico' });
  await expect(page.getByRole('heading', { name: 'Histórico' })).toBeVisible();
  await expectAccessible(page, 'Histórico');
});

test('Open drawer has no serious or critical axe violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await joinAs(page, { prefix: 'A11y Drawer' });
  await page.getByTestId('open-drawer').click();
  await expect(page.getByTestId('drawer-history')).toBeVisible();
  await expectAccessible(page, 'Drawer aberto');
});

test('Quick Launch has no serious or critical axe violations', async ({ page }) => {
  await joinAs(page, { prefix: 'A11y Lançamento', role: 'write' });
  await page.goto('/launch');
  await expect(page.getByTestId('service-type-trigger')).toBeVisible();
  await expectAccessible(page, 'Lançamento');
});

test('Members has no serious or critical axe violations for an admin', async ({ page }) => {
  await joinAs(page, { prefix: 'A11y Membros', role: 'admin' });
  await page.goto('/members');
  await expect(page.getByRole('heading', { name: 'Membros' })).toBeVisible();
  await expectAccessible(page, 'Membros');
});

test('Keyboard only: enter the congregation, open the drawer, reach history and Escape restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);

  // Tela 1: Tab reaches each field in order, Enter submits.
  await tabTo(page, 'initial-name-input');
  await page.keyboard.type('Teclado A11y');
  await tabTo(page, 'initial-congregation-input');
  await page.keyboard.type(fixtureCongregation);
  await tabTo(page, 'initial-enter-button');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/history$/);

  // The drawer opens from the keyboard and traps focus inside it.
  await tabTo(page, 'open-drawer');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('drawer-history')).toBeVisible();
  await tabTo(page, 'drawer-history');

  // Escape closes the overlay and returns focus to the hamburger trigger.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-drawer')).toBeFocused();
  await expect.poll(async () => (await page.getByTestId('drawer-history').boundingBox())?.x ?? 0).toBeLessThan(0);

  // Reopen and navigate to History with Enter.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('drawer-history')).toBeVisible();
  await tabTo(page, 'drawer-history');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/history$/);
});
