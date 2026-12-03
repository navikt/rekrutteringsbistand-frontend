import { gotoApp } from '@/tests/gotoApp';
import { expect, test } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

// ────────────────────────────────────────────────────────
// 1. Rediger eksisterende stilling – grunnleggende innhold
// ────────────────────────────────────────────────────────
test.describe('Rediger stilling', () => {
  test('Viser riktig header for eksisterende stilling', async ({ page }) => {
    await gotoApp(page, '/stilling/minStilling/rediger');

    // Brødsmulesti viser at vi er på redigeringssiden
    await expect(
      page.getByRole('navigation', { name: 'Brødsmulesti' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Avbryt' })).toBeVisible();
  });

  test('Viser alle stilling-moduler', async ({ page }) => {
    await gotoApp(page, '/stilling/minStilling/rediger');

    const moduler = [
      'Om jobben',
      'Praktiske forhold',
      'Om virksomheten',
      'Sektor',
      'Sted',
      'Viktige datoer',
      'Om tilrettelegging',
      'Om stillingsoppdraget',
    ];

    for (const modul of moduler) {
      await expect(page.getByRole('heading', { name: modul })).toBeVisible();
    }
  });

  test('Viser Avbryt og Slett-knapper', async ({ page }) => {
    await gotoApp(page, '/stilling/minStilling/rediger');

    await expect(page.getByRole('button', { name: 'Avbryt' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Slett' })).toBeVisible();
  });

  test('Kan ikke redigere ekstern stilling', async ({ page }) => {
    await gotoApp(page, '/stilling/eksternStilling/rediger');

    await expect(
      page.getByText('Kan ikke endre stilling fra arbeidsplassen.no'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Tilbake', exact: true }),
    ).toBeVisible();
  });
});

// ────────────────────────────────────────────────────────
// 2. Rediger etterregistrering – formidling-moduler
// ────────────────────────────────────────────────────────
test.describe('Rediger etterregistrering', () => {
  test('Viser formidling-moduler for etterregistrering', async ({ page }) => {
    await gotoApp(page, '/etterregistrering/etterregistreringApen/rediger');

    const moduler = [
      'Yrkestittel',
      'Virksomheten',
      'Sektor',
      'Ansettelsesform',
      'Sted',
      'Inkludering',
    ];

    for (const modul of moduler) {
      await expect(
        page.getByText(modul, { exact: true }).first(),
      ).toBeVisible();
    }
  });

  test('Viser Slett-knapp men ikke Avbryt for etterregistrering', async ({
    page,
  }) => {
    await gotoApp(page, '/etterregistrering/etterregistreringApen/rediger');

    await expect(page.getByRole('button', { name: 'Slett' })).toBeVisible();
    // Etterregistrering skjuler Avbryt-knappen
    await expect(page.getByRole('button', { name: 'Avbryt' })).toBeHidden();
  });
});

// ────────────────────────────────────────────────────────
// 3. Sted – Norge er for vidt som sted
// ────────────────────────────────────────────────────────
test.describe('Sted i stillingsredigering', () => {
  test('Norge kan ikke velges, men fylker kan fortsatt velges', async ({
    page,
  }) => {
    await gotoApp(page, '/stilling/minStilling/rediger');

    await page
      .getByRole('button', { name: 'Legg til land, fylke eller kommune' })
      .click();
    const stedVelger = page.getByRole('combobox', {
      description: 'Du kan velge flere kommuner, fylker eller land',
    });
    await stedVelger.fill('nor');

    await expect(
      page.getByRole('option', { name: 'Nordland (fylke)' }),
    ).toBeVisible();
    await expect(
      page.getByRole('option', { name: 'Norge (land)' }),
    ).toHaveCount(0);

    await page.getByRole('option', { name: 'Nordland (fylke)' }).click();
    await expect(
      page.getByRole('button', { name: /Nordland \(fylke\)/ }),
    ).toBeVisible();
  });

  test('Eksisterende Norge vises og kan fjernes uten å fjerne kommunen', async ({
    page,
  }) => {
    // Kommunen har også land Norge, men skal ikke fjernes sammen med Norge
    await page.route(
      '**/api/stilling/rekrutteringsbistandstilling/minStilling',
      async (route) => {
        const respons = await route.fetch();
        const data = await respons.json();
        data.stilling.locationList = [
          ...data.stilling.locationList,
          {
            address: null,
            postalCode: null,
            city: null,
            county: 'OSLO',
            municipal: 'OSLO',
            municipalCode: '0301',
            country: 'NORGE',
          },
          {
            address: null,
            postalCode: null,
            city: null,
            county: null,
            municipal: null,
            municipalCode: null,
            country: 'NORGE',
          },
        ];
        await route.fulfill({ response: respons, json: data });
      },
    );

    await gotoApp(page, '/stilling/minStilling/rediger');

    const norgeChip = page.getByRole('button', { name: /Norge \(land\)/ });
    await expect(norgeChip).toBeVisible();

    await norgeChip.click();

    await expect(norgeChip).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Oslo \(kommune\)/ }),
    ).toBeVisible();
  });
});
