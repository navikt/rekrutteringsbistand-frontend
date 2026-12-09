import { gotoApp } from '@/tests/gotoApp';
import { slåPåMørkModus } from '@/tests/mørkModus';
import { tilgjengelighetstest } from '@navikt/toi-next-frontend/a11y';
import { expect, Page, test } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

const kandidaterEndepunkt =
  /\/api\/kandidat\/veileder\/stilling\/[^/]+\/kandidater(\?.*)?$/;

// ────────────────────────────────────────────────────────
// Kandidatliste – visning inne i stilling
// ────────────────────────────────────────────────────────
test.describe('Kandidatliste', () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page, '/stilling/minStilling');
    await page.getByRole('tab', { name: 'Jobbsøkere (300)' }).click();
  });

  test('Viser kandidater i listen', async ({ page }) => {
    await expect(page.getByTestId('stillings-kort').first()).toBeVisible();
  });

  test('Viser søkefelt for kandidatfiltrering', async ({ page }) => {
    await expect(page.getByPlaceholder('Søk i kandidatene')).toBeVisible();
  });

  test('Viser filter for hendelse og intern status', async ({ page }) => {
    await expect(
      page.getByText('Hendelse', { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText('Intern status').first()).toBeVisible();
  });

  test('Viser Vis slettede-bryter', async ({ page }) => {
    await expect(page.getByText('Vis slettede')).toBeVisible();
  });

  test('Viser handlingsknapper for kandidater', async ({ page }) => {
    await expect(page.getByText('Spør om å dele CV')).toBeVisible();
    await expect(page.getByText('Del CV med arbeidsgiver')).toBeVisible();
    await expect(page.getByText('Send tips')).toBeHidden();
  });

  test('Viser sorterbare kolonneoverskrifter', async ({ page }) => {
    const main = page.locator('main');
    await expect(main.getByRole('button', { name: 'Navn' })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Lagt til' })).toBeVisible();
    await expect(
      main.getByRole('button', { name: 'Siste hendelse' }),
    ).toBeVisible();
  });

  test('Viser usynlig kandidat', async ({ page }) => {
    await expect(page.getByText('Usynlig kandidat')).toBeVisible();
  });

  test('Kan markere alle kandidater', async ({ page }) => {
    const checkbox = page.getByRole('checkbox', {
      name: 'Marker alle på siden',
      exact: true,
    });

    await checkbox.check();

    await expect(
      page.getByRole('checkbox', { name: /^Fjern markerte \(\d+\)$/ }),
    ).toBeChecked();
  });

  test('Viser "Legg til jobbsøker"-dropdown med valg', async ({ page }) => {
    const knapp = page.getByRole('button', { name: 'Legg til jobbsøker' });
    await expect(knapp).toBeVisible();

    await knapp.click();

    await expect(
      page.getByRole('menuitem', { name: 'Finn jobbsøker' }),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Legg til via fødselsnummer' }),
    ).toBeVisible();
  });

  test('Kan åpne "Legg til via fødselsnummer"-dialog fra menyen', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Legg til jobbsøker' }).click();
    await page
      .getByRole('menuitem', { name: 'Legg til via fødselsnummer' })
      .click();

    await expect(
      page.getByRole('textbox', { name: 'Fødselsnummer på jobbsøker' }),
    ).toBeVisible();
  });

  tilgjengelighetstest(test, { utvidet: true, mørkModus: slåPåMørkModus });
});

// ────────────────────────────────────────────────────────
// Kandidatliste – del CV med arbeidsgiver
// ────────────────────────────────────────────────────────
test.describe('Del CV med arbeidsgiver', () => {
  const DEL_CV_ENDEPUNKT =
    '**/api/kandidat/veileder/kandidatlister/*/deltekandidater';

  const åpneDialog = async (page: Page) => {
    await page
      .getByRole('checkbox', { name: 'Marker alle på siden', exact: true })
      .check();
    await page.getByRole('button', { name: /Del CV med arbeidsgiver/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Del med arbeidsgiver' });
    await expect(dialog).toBeVisible();
    return dialog;
  };

  test.beforeEach(async ({ page }) => {
    await gotoApp(page, '/stilling/minStilling');
    await page.getByRole('tab', { name: 'Jobbsøkere (300)' }).click();
  });

  test('Åpner dialog og lukker med Avbryt', async ({ page }) => {
    const dialog = await åpneDialog(page);

    await dialog.getByRole('button', { name: 'Vis kandidater' }).click();
    await expect(dialog.getByRole('table')).toBeVisible();

    await dialog.getByRole('button', { name: 'Avbryt' }).click();
    await expect(dialog).toBeHidden();
  });

  test('Forhåndsvisning erstatter plassholdere og viser hele e-posten', async ({
    page,
  }) => {
    const dialog = await åpneDialog(page);
    await dialog.getByRole('button', { name: 'Forhåndsvis e-posten' }).click();

    const iframe = dialog.locator('iframe[title="forhåndsvisning"]');
    const iframeRamme = iframe.contentFrame();

    await expect(iframeRamme.locator('#tittel')).not.toHaveText(
      'stillingstittel',
    );
    await expect(iframeRamme.locator('#stillingstittel')).not.toHaveText(
      'stillingstittel',
    );
    await expect(iframeRamme.locator('#avsender')).not.toHaveText('avsender');
    await expect(iframeRamme.locator('#avsender')).not.toBeEmpty();

    // Iframen skal ha høyde etter innholdet, uten intern scroll eller avkutting
    await expect
      .poll(() =>
        iframeRamme
          .locator('body')
          .evaluate(
            (body) => body.getBoundingClientRect().bottom <= window.innerHeight,
          ),
      )
      .toBe(true);
    await expect
      .poll(() => iframe.evaluate((el) => el.getBoundingClientRect().height))
      .toBeGreaterThan(0);
  });

  test('Deler kandidater og lukker dialogen ved suksess', async ({ page }) => {
    let body: Record<string, unknown> | null = null;
    await page.route(DEL_CV_ENDEPUNKT, async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ status: 204 });
    });

    const dialog = await åpneDialog(page);
    await dialog.getByRole('button', { name: 'Del kandidatene' }).click();

    await expect(dialog).toBeHidden();
    expect(body).toMatchObject({
      epostMottakere: expect.any(Array),
      kandidater: expect.any(Array),
    });
  });

  test('Sender bare ett POST-kall ved dobbeltklikk på Del kandidatene', async ({
    page,
  }) => {
    let antallPostKall = 0;
    let fullfør!: () => void;
    const venter = new Promise<void>((resolve) => (fullfør = resolve));
    await page.route(DEL_CV_ENDEPUNKT, async (route) => {
      if (route.request().method() === 'POST') antallPostKall++;
      await venter;
      await route.fulfill({ status: 204 });
    });

    const dialog = await åpneDialog(page);
    const delKnapp = dialog.getByRole('button', { name: 'Del kandidatene' });

    try {
      await delKnapp.dblclick({ delay: 50 });
      await expect.poll(() => antallPostKall).toBe(1);
      await expect(
        dialog.getByRole('button', { name: 'Venter…' }),
      ).toBeDisabled();
    } finally {
      fullfør();
    }

    await expect(dialog).toBeHidden();
    expect(antallPostKall).toBe(1);
  });

  test('Viser feilmelding ved feil og tillater nytt forsøk', async ({
    page,
  }) => {
    await page.route(DEL_CV_ENDEPUNKT, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Noe gikk galt' }),
      }),
    );

    const dialog = await åpneDialog(page);
    await dialog.getByRole('button', { name: 'Del kandidatene' }).click();

    await expect(
      dialog.getByText(/Kunne ikke dele kandidatene med arbeidsgiver/),
    ).toBeVisible({ timeout: 15000 });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Avbryt' })).toBeEnabled();
    await expect(
      dialog.getByRole('button', { name: 'Del kandidatene' }),
    ).toBeEnabled();

    await page.route(DEL_CV_ENDEPUNKT, (route) =>
      route.fulfill({ status: 204 }),
    );
    await dialog.getByRole('button', { name: 'Del kandidatene' }).click();
    await expect(dialog).toBeHidden();
  });

  for (const { format, body } of [
    {
      format: 'ProblemDetails med feil',
      body: {
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        detail: 'Bad Request',
        feil: 'Kandidaten er allerede delt',
      },
    },
    {
      format: 'gammelt format med message',
      body: { message: 'Kandidaten er allerede delt' },
    },
  ]) {
    test(`Viser feilmeldingen fra kandidat-api ved ${format}`, async ({
      page,
    }) => {
      await page.route(DEL_CV_ENDEPUNKT, (route) =>
        route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify(body),
        }),
      );

      const dialog = await åpneDialog(page);
      await dialog.getByRole('button', { name: 'Del kandidatene' }).click();

      await expect(
        dialog.getByText(
          'Kunne ikke dele kandidatene med arbeidsgiver. Feilmelding er «Kandidaten er allerede delt».',
        ),
      ).toBeVisible({ timeout: 15000 });
    });
  }

  test('Dialogen kan ikke lukkes mens deling pågår', async ({ page }) => {
    let fullfør!: () => void;
    const venter = new Promise<void>((resolve) => (fullfør = resolve));
    await page.route(DEL_CV_ENDEPUNKT, async (route) => {
      await venter;
      await route.fulfill({ status: 204 });
    });

    const dialog = await åpneDialog(page);
    await dialog.getByRole('button', { name: 'Del kandidatene' }).click();

    await expect(dialog.getByRole('button', { name: 'Avbryt' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();

    fullfør();
    await expect(dialog).toBeHidden();
  });
});

// ────────────────────────────────────────────────────────
// Kandidatliste – paginering
// ────────────────────────────────────────────────────────
test.describe('Kandidatliste paginering', () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page, '/stilling/minStilling');
    await page.getByRole('tab', { name: 'Jobbsøkere (300)' }).click();
  });

  test('Viser pagineringsinfo med riktig tekst', async ({ page }) => {
    await expect(page.getByText('1-25 av 266')).toBeVisible();
  });

  test('Forrige side-knapp er deaktivert på første side', async ({ page }) => {
    await expect(
      page.getByRole('button', { name: 'Forrige side' }),
    ).toBeDisabled();
  });

  test('Navigerer til neste side', async ({ page }) => {
    await page.getByRole('button', { name: 'Neste side' }).click();
    await expect(page.getByText('26-50 av 266')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Forrige side' }),
    ).toBeEnabled();
  });

  test('Navigerer tilbake til forrige side', async ({ page }) => {
    await page.getByRole('button', { name: 'Neste side' }).click();
    await expect(page.getByText('26-50 av 266')).toBeVisible();

    await page.getByRole('button', { name: 'Forrige side' }).click();
    await expect(page.getByText('1-25 av 266')).toBeVisible();
  });

  test('Endrer antall per side', async ({ page }) => {
    await page.getByLabel('Antall per side').selectOption('50');
    await expect(page.getByText('1-50 av 266')).toBeVisible();
  });

  test('Endrer antall per side tilbakestiller til side 1', async ({ page }) => {
    await page.getByRole('button', { name: 'Neste side' }).click();
    await expect(page.getByText('26-50 av 266')).toBeVisible();

    await page.getByLabel('Antall per side').selectOption('50');
    await expect(page.getByText('1-50 av 266')).toBeVisible();
  });

  test('Oppdaterer URL med sideparameter', async ({ page }) => {
    await page.getByRole('button', { name: 'Neste side' }).click();
    await expect(page).toHaveURL(/kandidatSide=2/);
  });

  test('Oppdaterer URL med antall-parameter', async ({ page }) => {
    await page.getByLabel('Antall per side').selectOption('50');
    await expect(page).toHaveURL(/kandidatlisteAntall=50/);
  });
});

// ────────────────────────────────────────────────────────
// Kandidatliste – feilvisning ved henting av kandidater
// ────────────────────────────────────────────────────────
test.describe('Kandidatliste – feil ved henting av kandidater', () => {
  const gåTilKandidatlisteMedFeil = async (page: Page, status: number) => {
    await page.route(kandidaterEndepunkt, (route) =>
      route.fulfill({ status, json: { feil: `Syntetisk feil ${status}` } }),
    );
    await gotoApp(page, '/stilling/minStilling');
    await page.getByRole('tab', { name: /^Jobbsøkere/ }).click();
  };

  test('Viser «Ta eierskap» ved 403', async ({ page }) => {
    await gåTilKandidatlisteMedFeil(page, 403);

    await expect(
      page.getByText('Feil ved henting av kandidater'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Ta eierskap' }),
    ).toBeVisible();
  });

  test('Viser feilmelding uten «Ta eierskap» ved 500', async ({ page }) => {
    await gåTilKandidatlisteMedFeil(page, 500);

    await expect(
      page.getByText('Feil ved henting av kandidater'),
    ).toBeVisible();
    await expect(page.getByText('Serverfeil')).toBeVisible();
    await expect(
      page.getByText('Du får ikke vise kandidater hvis du ikke er eier'),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ta eierskap' })).toHaveCount(
      0,
    );
  });
});

// ────────────────────────────────────────────────────────
// Kandidatliste – feil ved ny henting etter endring
// ────────────────────────────────────────────────────────
test.describe('Kandidatliste – feil ved ny henting etter endring', () => {
  const INTERN_STATUS_ENDEPUNKT =
    '**/api/kandidat/veileder/kandidatlister/*/kandidater/*/status';

  test('Viser feil når lista ikke kan hentes etter endret intern status, og laster lista på nytt uten å endre igjen', async ({
    page,
  }) => {
    let antallEndringer = 0;
    await page.route(INTERN_STATUS_ENDEPUNKT, async (route) => {
      antallEndringer++;
      await route.fulfill({ status: 204 });
    });
    await gotoApp(page, '/stilling/minStilling');
    await page.getByRole('tab', { name: /^Jobbsøkere/ }).click();
    const endreStatusKnapp = page.getByRole('button', {
      name: 'Endre intern status',
    });
    const kort = page
      .getByTestId('stillings-kort')
      .filter({ has: endreStatusKnapp })
      .first();
    await expect(kort).toBeVisible();
    const nyStatus =
      (await kort.getByText('Til intervju').count()) > 0
        ? 'Kontaktet'
        : 'Til intervju';

    await page.route(kandidaterEndepunkt, (route) =>
      route.fulfill({ status: 500, json: { feil: 'Syntetisk feil 500' } }),
    );
    await kort.getByRole('button', { name: 'Endre intern status' }).click();
    await page.getByRole('menuitem', { name: nyStatus }).click();

    await expect(
      page.getByText('Feil ved henting av kandidater'),
    ).toBeVisible();
    expect(antallEndringer).toBe(1);

    await page.unroute(kandidaterEndepunkt);
    await page.reload();
    await page.getByRole('tab', { name: /^Jobbsøkere/ }).click();
    await expect(page.getByTestId('stillings-kort').first()).toBeVisible();
    expect(antallEndringer).toBe(1);
  });
});
