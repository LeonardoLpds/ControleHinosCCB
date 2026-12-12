import { expect, test } from '@playwright/test';
import { congregationId, enterCongregation, fixtureCongregation, openApp, openDrawerItem, uniqueSuffix } from '../helpers.mjs';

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
