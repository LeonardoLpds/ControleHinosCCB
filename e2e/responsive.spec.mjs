import { expect, test } from '@playwright/test';

/**
 * Responsive smoke for the UX V2 layout (#38). At 320, 390, 768 and 1280 every
 * checked screen keeps its content inside the viewport, key elements stay
 * visible and actionable, the drawer opens from the left and the datepicker
 * opens and selects a day. Only external behavior is asserted: viewport
 * overflow, visible controls and what the Usuário clicks.
 */

const viewports = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
];

const uniqueSuffix = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function expectNoHorizontalOverflow(page, screen) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    scrollWidth,
    `${screen} overflows horizontally: scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`,
  ).toBeLessThanOrEqual(innerWidth);
}

async function createCongregation(page) {
  const suffix = uniqueSuffix();
  await page.goto('/');
  await page.getByTestId('initial-name-input').fill(`Admin Responsivo ${suffix}`);
  await page.getByTestId('initial-congregation-input').fill(`Comum Responsiva ${suffix}`);
  await page.getByTestId('initial-enter-button').click();
  await expect(page).toHaveURL(/\/create-congregation\?/);
  await page.getByTestId('create-congregation-email-input').fill(`responsivo-${suffix}@example.com`);
  await page.getByTestId('create-congregation-submit').click();
  await expect(page).toHaveURL(/\/launch$/);
}

const drawerItemX = async (page, testId) => (await page.getByTestId(testId).boundingBox())?.x ?? null;

async function openDrawer(page) {
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerItemX(page, 'drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
}

async function navigateFromDrawer(page, testId, { expanded }) {
  if (!expanded) await openDrawer(page);
  await page.getByTestId(testId).click();
}

/** Opens the calendar dialog on a DateField and picks the first day offered. */
async function selectFirstDay(page, testId) {
  const trigger = page.getByTestId(testId);
  await trigger.click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  const day = dialog.locator('[data-day] button').first();
  const iso = await day.evaluate((button) => button.closest('[data-day]')?.getAttribute('data-day'));
  expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await day.click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const [year, month, dayOfMonth] = iso.split('-');
  await expect(trigger).toContainText(`${dayOfMonth}/${month}/${year}`);
}

for (const viewport of viewports) {
  test(`Responsive smoke at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const expanded = viewport.width >= 840;

    // Tela 1: the entry form fits and its controls accept input.
    await page.goto('/');
    const nameInput = page.getByTestId('initial-name-input');
    await expect(nameInput).toBeVisible();
    await expect(nameInput).toBeEditable();
    await expect(page.getByTestId('initial-congregation-input')).toBeEditable();
    await expect(page.getByTestId('initial-enter-button')).toBeEnabled();
    await expectNoHorizontalOverflow(page, 'Tela 1');

    await createCongregation(page);

    // Quick Launch: the key controls are visible, enabled and the date can be
    // picked from the calendar dialog.
    await expect(page.getByTestId('service-type-trigger')).toBeEnabled();
    await expect(page.getByTestId('position-trigger')).toBeEnabled();
    await expect(page.getByTestId('song-input')).toBeEditable();
    await expect(page.getByTestId('submit-performance')).toBeDisabled();
    await selectFirstDay(page, 'service-date');
    await page.getByTestId('song-input').fill('12');
    await expect(page.getByTestId('submit-performance')).toBeEnabled();
    await expectNoHorizontalOverflow(page, 'Lançar Hinos');

    // Drawer: hidden off-screen on compact/medium until opened, always on the
    // left; permanent from the expanded breakpoint.
    if (!expanded) {
      await expect.poll(async () => (await drawerItemX(page, 'drawer-history')) ?? 0).toBeLessThan(0);
      await openDrawer(page);
    }
    const drawerX = await drawerItemX(page, 'drawer-history');
    expect(drawerX).not.toBeNull();
    expect(drawerX).toBeGreaterThanOrEqual(0);
    expect(drawerX).toBeLessThan(viewport.width);
    await expectNoHorizontalOverflow(page, 'Drawer aberto');
    if (!expanded) await page.keyboard.press('Escape');

    // Every authenticated screen fits and keeps its main control reachable.
    const screens = [
      { testId: 'drawer-history', url: /\/history$/, screen: 'Histórico', keyTestId: 'history-date' },
      { testId: 'drawer-rehearsal', url: /\/rehearsal$/, screen: 'Ensaio Mensal', keyTestId: 'rehearsal-add-button' },
      { testId: 'drawer-analytics', url: /\/analytics$/, screen: 'Analítica', keyText: 'Ranking de hinos' },
      { testId: 'drawer-members', url: /\/members$/, screen: 'Membros', keyText: 'Membros da Comum Congregação' },
      { testId: 'drawer-launch', url: /\/launch$/, screen: 'Lançar Hinos', keyTestId: 'song-input' },
    ];
    for (const screen of screens) {
      await navigateFromDrawer(page, screen.testId, { expanded });
      await expect(page).toHaveURL(screen.url);
      if (screen.keyTestId) await expect(page.getByTestId(screen.keyTestId)).toBeVisible();
      if (screen.keyText) await expect(page.getByText(screen.keyText).first()).toBeVisible();
      await expectNoHorizontalOverflow(page, screen.screen);
    }
  });
}
