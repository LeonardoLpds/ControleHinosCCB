import { expect, test } from '@playwright/test';
import { drawerX, enterCongregation, fixtureCongregation, openApp } from '../helpers.mjs';

test('Drawer sits on the left, overlays on mobile, stays permanent on desktop, closes after navigation and Escape returns focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await enterCongregation(page, { name: 'Drawer Responsivo', congregation: fixtureCongregation });
  await expect(page).toHaveURL(/\/history$/);

  // Mobile: the drawer opens from the left edge and closes after navigating.
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  await page.getByTestId('drawer-rehearsal').click();
  await expect(page).toHaveURL(/\/rehearsal$/);
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? 0).toBeLessThan(0);

  // Escape closes and returns focus to the trigger on web.
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-drawer')).toBeFocused();
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? 0).toBeLessThan(0);

  // Medium keeps the overlay drawer.
  await page.setViewportSize({ width: 768, height: 900 });
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? 0).toBeLessThan(0);
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');

  // Expanded: persistent sidebar without opening it, still on the left.
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);

  // Every entry for the reader role survives at both ends of the width range.
  const readerEntries = ['drawer-history', 'drawer-rehearsal', 'drawer-analytics', 'drawer-request-access', 'drawer-account', 'drawer-leave'];
  for (const testId of readerEntries) await expect(page.getByTestId(testId)).toHaveCount(1);
  await expect(page.getByTestId('drawer-launch')).toHaveCount(0);
  await expect(page.getByTestId('drawer-members')).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByTestId('open-drawer').click();
  await expect.poll(async () => (await drawerX(page, 'drawer-history')) ?? -1).toBeGreaterThanOrEqual(0);
  for (const testId of readerEntries) await expect(page.getByTestId(testId)).toHaveCount(1);
});
