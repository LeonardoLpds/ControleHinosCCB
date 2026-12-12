import { expect, test } from '@playwright/test';
import { createCongregation, pickDate, uniqueSuffix } from '../helpers.mjs';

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
