import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

const congregationId = 'f1000000-0000-0000-0000-000000000001';

test('anonymous member requests writing and safely retries an execution after context changes', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('start-anonymous').click();
  await expect(page.getByText('Sessão anônima iniciada.')).toBeVisible();
  await page.getByTestId('discover-congregations').click();
  await page.getByTestId(`join-congregation-${congregationId}`).click();
  await expect(page.getByText('Participante · Leitura')).toBeVisible();
  await page.getByTestId('open-drawer').click();
  await page.getByTestId('drawer-request-access').click();
  await page.getByTestId('access-request-option-write').click();
  await expect(page.getByText(/Solicitação de Escrita enviada ao Admin\./)).toBeVisible();

  execFileSync('npx', ['--yes', 'supabase', 'db', 'query',
    `update public.memberships set role = 'write' where congregation_id = '${congregationId}'`], { stdio: 'ignore' });
  await page.reload();
  await expect(page.getByText('Participante · Escrita')).toBeVisible();
  await page.getByTestId('open-drawer').click();
  await page.getByTestId('drawer-launch').click();

  const requests = [];
  await page.route('**/rest/v1/rpc/append_performance', async (route) => {
    requests.push(route.request().postDataJSON());
    const response = await route.fetch();
    if (requests.length === 1) await route.abort('failed');
    else await route.fulfill({ response });
  });

  await page.getByTestId('service-date').fill('2026-12-04');
  await page.getByTestId('service-type-trigger').click();
  await page.getByTestId('service-type-official').click();
  await page.getByTestId('position-trigger').click();
  await page.getByTestId('position-hymn_1').click();
  await page.getByTestId('song-input').fill('12');
  await page.getByTestId('submit-performance').click();
  await expect(page.getByText(/Falha ao salvar\. O rascunho foi mantido:/)).toBeVisible();
  await expect(page.getByText('Rascunho pendente: 12 · Culto Oficial em 2026-12-04 · Hino 1')).toBeVisible();

  await page.getByTestId('service-date').fill('2026-12-11');
  await page.getByTestId('service-type-trigger').click();
  await page.getByTestId('service-type-youth').click();
  await page.getByTestId('position-trigger').click();
  await page.getByTestId('position-closing').click();
  await page.getByTestId('retry-performance').click();
  await expect(page.getByText('Execução registrada.')).toBeVisible();

  expect(requests).toEqual([
    { target_date: '2026-12-04', target_type: 'official', song_kind: 'hymn', song_number: 12, liturgical_position: 'hymn_1', submission_id: expect.any(String) },
    { target_date: '2026-12-04', target_type: 'official', song_kind: 'hymn', song_number: 12, liturgical_position: 'hymn_1', submission_id: requests[0].submission_id },
  ]);

  await page.getByTestId('open-drawer').click();
  await page.getByTestId('drawer-history').click();
  await page.getByTestId('history-date').fill('2026-12-04');
  await page.getByTestId('history-service-type-official').click();
  await expect(page.getByText('1. 12 · Hino 1', { exact: true })).toHaveCount(1);
  await page.getByTestId('history-date').fill('2026-12-11');
  await page.getByTestId('history-service-type-youth').click();
  await expect(page.getByText('1. 12 · Encerramento', { exact: true })).toHaveCount(0);
});

test('two writable app sessions append concurrently with unique ordered performances', async ({ browser }) => {
  const first = await browser.newPage();
  const second = await browser.newPage();
  for (const page of [first, second]) {
    await page.goto('/');
    await page.getByTestId('start-anonymous').click();
    await expect(page.getByText('Sessão anônima iniciada.')).toBeVisible();
    await page.getByTestId('discover-congregations').click();
    await page.getByTestId(`join-congregation-${congregationId}`).click();
    await expect(page.getByText('Participante · Leitura')).toBeVisible();
  }
  execFileSync('npx', ['--yes', 'supabase', 'db', 'query',
    `update public.memberships set role = 'write' where congregation_id = '${congregationId}'`], { stdio: 'ignore' });
  await Promise.all([first.reload(), second.reload()]);
  await expect(first.getByText('Participante · Escrita')).toBeVisible();
  await expect(second.getByText('Participante · Escrita')).toBeVisible();
  for (const page of [first, second]) {
    await page.getByTestId('open-drawer').click();
    await page.getByTestId('drawer-launch').click();
  }

  for (const [page, song, position] of [[first, '31', 'hymn_1'], [second, '32', 'hymn_2']]) {
    await page.getByTestId('service-date').fill('2026-12-05');
    await page.getByTestId('service-type-trigger').click();
    await page.getByTestId('service-type-official').click();
    await page.getByTestId('position-trigger').click();
    await page.getByTestId(`position-${position}`).click();
    await page.getByTestId('song-input').fill(song);
  }
  await Promise.all([first.getByTestId('submit-performance').click(), second.getByTestId('submit-performance').click()]);
  await expect(first.getByText('Execução registrada.')).toBeVisible();
  await expect(second.getByText('Execução registrada.')).toBeVisible();

  await first.reload();
  await expect(first.getByText('Participante · Escrita')).toBeVisible();
  await first.getByTestId('open-drawer').click();
  await first.getByTestId('drawer-history').click();
  await first.getByTestId('history-date').fill('2026-12-05');
  await first.getByTestId('history-service-type-official').click();
  const rows = first.getByText(/^[12]\. (31|32) · Hino [12]$/);
  await expect.poll(async () => rows.allTextContents()).toHaveLength(2);
  const history = await rows.allTextContents();
  expect(history.map((row) => Number(row.match(/^(\d+)/)?.[1])).sort()).toEqual([1, 2]);
  expect(history.map((row) => row.match(/\. (\d+) /)?.[1]).sort()).toEqual(['31', '32']);
});
