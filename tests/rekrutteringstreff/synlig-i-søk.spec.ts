import { rekrutteringstreffMock } from '@/app/api/rekrutteringstreff/[...slug]/rekrutteringstreffMock';
import type { RekrutteringstreffDTO } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import { lagretSynligISøk } from '@/app/api/rekrutteringstreff/rekrutteringstreff.msw';
import {
  ANDRES_SKJULTE_WORKOP_ID,
  ANDRES_SYNLIGE_WORKOP_ID,
  ANDRES_WORKOP_KONTOR,
  byggSokRespons,
} from '@/app/api/rekrutteringstreff/sok/rekrutteringstreffSokMock';
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';
import { gotoApp } from '@/tests/gotoApp';
import { expect, type Page, test } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

test.describe('synligISøk i mockene', () => {
  test('søket skjuler andres WorkOp som ikke er synlig i søk', () => {
    const ider = byggSokRespons({ side: 1, antallPerSide: 100 }).treff.map(
      (treff) => treff.id,
    );

    expect(ider).toContain(ANDRES_SYNLIGE_WORKOP_ID);
    expect(ider).not.toContain(ANDRES_SKJULTE_WORKOP_ID);
    expect(ider).toContain('workop');
  });

  test('søkeresponsen inneholder ikke synligISøk', () => {
    const { treff } = byggSokRespons({ side: 1, antallPerSide: 100 });

    expect(treff.some((t) => 'synligISøk' in t)).toBe(false);
  });

  test('detaljmocken for andres WorkOp har kategori og synlighet fra søket', () => {
    expect(rekrutteringstreffMock(ANDRES_SKJULTE_WORKOP_ID)).toMatchObject({
      kategori: RekrutteringstreffKategori.WORKOP,
      synligISøk: false,
    });
    expect(rekrutteringstreffMock(ANDRES_SYNLIGE_WORKOP_ID)).toMatchObject({
      kategori: RekrutteringstreffKategori.WORKOP,
      synligISøk: true,
    });
  });

  test('lagring følger backend: vanlige treff er alltid synlige', () => {
    const { REKRUTTERINGSTREFF, WORKOP } = RekrutteringstreffKategori;

    expect(lagretSynligISøk(REKRUTTERINGSTREFF, false, false)).toBe(true);
    expect(lagretSynligISøk(WORKOP, false, true)).toBe(false);
    expect(lagretSynligISøk(WORKOP, true, false)).toBe(true);
    expect(lagretSynligISøk(WORKOP, null, true)).toBe(true);
    expect(lagretSynligISøk(WORKOP, undefined, false)).toBe(false);
  });
});

/**
 * Holder treffet i lokal tilstand i stedet for i delt MSW-state, slik at
 * parallelle tester mot samme treff-id ikke påvirker hverandre.
 */
async function mockTreffLokalt(
  page: Page,
  id: string,
  { feilVedLagring = false }: { feilVedLagring?: boolean } = {},
) {
  let treff: RekrutteringstreffDTO = rekrutteringstreffMock(id);
  const lagredeBodyer: Record<string, unknown>[] = [];

  await page.route(`**/api/rekrutteringstreff/${id}`, async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      return route.fulfill({ json: treff });
    }
    if (request.method() === 'PUT') {
      const body = request.postDataJSON() as Record<string, unknown>;
      lagredeBodyer.push(body);
      if (feilVedLagring) {
        return route.fulfill({ status: 500, json: { feil: 'Syntetisk feil' } });
      }
      treff = {
        ...treff,
        ...body,
        synligISøk: lagretSynligISøk(
          treff.kategori,
          body.synligISøk,
          treff.synligISøk,
        ),
      } as RekrutteringstreffDTO;
      return route.fulfill({ json: treff });
    }
    return route.fallback();
  });

  return { lagredeBodyer };
}

test.describe('Vis i søk på Om treffet', () => {
  test('eier kan skjule WorkOp fra søk', async ({ page }) => {
    const { lagredeBodyer } = await mockTreffLokalt(page, 'workop');
    await gotoApp(page, '/rekrutteringstreff/workop');

    const bryter = page.getByRole('checkbox', { name: 'Vis i søk' });
    await expect(bryter).toBeChecked();

    await bryter.click();

    await expect(bryter).not.toBeChecked();
    expect(lagredeBodyer).toHaveLength(1);
    expect(lagredeBodyer[0]).toMatchObject({
      tittel: 'WorkOp',
      synligISøk: false,
    });
  });

  test('viser feilmelding og beholder verdien når lagring feiler', async ({
    page,
  }) => {
    await mockTreffLokalt(page, 'workop', { feilVedLagring: true });
    await gotoApp(page, '/rekrutteringstreff/workop');

    const bryter = page.getByRole('checkbox', { name: 'Vis i søk' });
    await bryter.click();

    await expect(
      page.getByText('Kunne ikke lagre innstillingen. Prøv igjen.'),
    ).toBeVisible();
    await expect(bryter).toBeChecked();
  });

  test('vises ikke for vanlige rekrutteringstreff', async ({ page }) => {
    await gotoApp(page, '/rekrutteringstreff/publisert');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Publisert' }),
    ).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Vis i søk' })).toHaveCount(
      0,
    );
  });
});

test.describe('Synlig i søk i redigering', () => {
  test('WorkOp-utkast starter skjult og lagrer valget automatisk', async ({
    page,
  }) => {
    const { lagredeBodyer } = await mockTreffLokalt(page, 'workop-utkast');
    await gotoApp(page, '/rekrutteringstreff/workop-utkast/rediger');

    await expect(
      page.getByRole('heading', { name: 'Synlig i søk?' }),
    ).toBeVisible();
    const bryter = page.getByRole('checkbox', { name: 'Vis i søk' });
    await expect(bryter).not.toBeChecked();

    await bryter.click();

    await expect(bryter).toBeChecked();
    await expect
      .poll(() => lagredeBodyer.at(-1)?.synligISøk, { timeout: 15_000 })
      .toBe(true);
  });

  test('vises ikke for vanlige rekrutteringstreff', async ({ page }) => {
    await gotoApp(page, '/rekrutteringstreff/utkast/rediger');

    await expect(page.getByLabel('Navn på treffet')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Synlig i søk?' }),
    ).toHaveCount(0);
  });
});

test('søket viser andres WorkOp bare når det er synlig i søk', async ({
  page,
}) => {
  await gotoApp(
    page,
    `/rekrutteringstreff?visning=valgte_kontorer&kontorer=${ANDRES_WORKOP_KONTOR}&statuser=`,
  );

  await expect(
    page.getByRole('heading', { name: 'Andres synlige WorkOp', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Andres skjulte WorkOp', exact: true }),
  ).toHaveCount(0);
});
