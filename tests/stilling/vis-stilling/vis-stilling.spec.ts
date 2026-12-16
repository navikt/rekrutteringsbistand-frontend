import type {
  JobbSøkerDTO,
  KandidatlisteKandidaterResponseDTO,
} from '@/app/api/kandidat/schema.zod';
import { StillingDataSchema } from '@/app/api/stilling/rekrutteringsbistandstilling/[slug]/stilling.dto';
import { gotoApp } from '@/tests/gotoApp';
import { slåPåMørkModus } from '@/tests/mørkModus';
import { visMørkModus } from '@/tests/visMørkModus';
import { tilgjengelighetstest } from '@navikt/toi-next-frontend/a11y';
import { expect, test } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

// ────────────────────────────────────────────────────────
// Vis stilling – grunnleggende innhold og tilgang
// ────────────────────────────────────────────────────────
test.describe('Vis stilling', () => {
  test.describe('Omfang i Om jobben', () => {
    for (const { navn, prosent, intervall, extent, forventet } of [
      {
        navn: '20 prosent',
        prosent: '20',
        intervall: null,
        extent: 'Heltid',
        forventet: 'Fast - Heltid og deltid',
      },
      {
        navn: '100 prosent',
        prosent: '100',
        intervall: null,
        extent: 'Heltid',
        forventet: 'Fast - Heltid',
      },
      {
        navn: 'prosentintervall',
        prosent: null,
        intervall: '20-100',
        extent: 'Heltid',
        forventet: 'Fast - Heltid og deltid',
      },
      {
        navn: 'prosentintervall sammen med 100 prosent',
        prosent: '100',
        intervall: '20-100',
        extent: 'Heltid',
        forventet: 'Fast - Heltid og deltid',
      },
      {
        navn: 'opprinnelig deltid',
        prosent: '20',
        intervall: null,
        extent: 'Deltid',
        forventet: 'Fast - Deltid',
      },
    ]) {
      test(`Viser riktig omfang ved ${navn}`, async ({ page }) => {
        await page.route(
          '**/api/stilling/rekrutteringsbistandstilling/minStilling',
          async (route) => {
            const respons = await route.fetch();
            const data = StillingDataSchema.parse(await respons.json());
            data.stilling.properties = {
              ...data.stilling.properties,
              engagementtype: 'Fast',
              extent,
              jobpercentage: prosent,
              jobpercentagerange: intervall,
            };
            await route.fulfill({ response: respons, json: data });
          },
        );

        await gotoApp(page, '/stilling/minStilling');
        await page.getByRole('tab', { name: 'Om stillingen' }).click();
        await expect(
          page.getByTestId('om-stillingen').getByText(forventet, {
            exact: true,
          }),
        ).toBeVisible();
      });
    }
  });

  test.describe('Stillingsprosent i Om jobben', () => {
    for (const { navn, prosent, forventet } of [
      { navn: 'manglende prosent', prosent: undefined, forventet: null },
      { navn: 'null', prosent: null, forventet: null },
      { navn: 'tom prosent', prosent: '', forventet: null },
      { navn: 'bare mellomrom', prosent: '   ', forventet: null },
      { navn: '20 prosent', prosent: '20', forventet: '20% stilling' },
      { navn: '100 prosent', prosent: '100', forventet: '100% stilling' },
      { navn: 'prosenttegn', prosent: '20%', forventet: '20% stilling' },
    ]) {
      test(`${forventet ? 'Viser' : 'Skjuler'} prosentfeltet ved ${navn}`, async ({
        page,
      }) => {
        await page.route(
          '**/api/stilling/rekrutteringsbistandstilling/minStilling',
          async (route) => {
            const respons = await route.fetch();
            const data = StillingDataSchema.parse(await respons.json());
            data.stilling.properties = {
              ...data.stilling.properties,
              extent: 'Heltid',
              jobpercentage: prosent,
              jobpercentagerange: '20-80',
            };
            await route.fulfill({ response: respons, json: data });
          },
        );

        await gotoApp(page, '/stilling/minStilling');
        await page.getByRole('tab', { name: 'Om stillingen' }).click();
        const prosentfelt = page
          .getByTestId('om-stillingen')
          .getByText(/(?:%|-)\s+stilling$/);
        if (forventet) {
          await expect(prosentfelt).toHaveText(forventet);
        } else {
          await expect(prosentfelt).toHaveCount(0);
        }
      });
    }
  });

  test.describe('Arbeidsspråk i Om jobben', () => {
    const språkverdier = [
      { navn: 'manglende språk', verdi: undefined, forventet: '' },
      { navn: 'null', verdi: null, forventet: '' },
      { navn: 'tom tekst', verdi: '', forventet: '' },
      { navn: 'bare mellomrom', verdi: '   ', forventet: '' },
      { navn: 'tom liste', verdi: '[]', forventet: '' },
      { navn: 'liste med tomme verdier', verdi: '["", null]', forventet: '' },
      { navn: 'liste med mellomrom', verdi: '["   ", "   "]', forventet: '' },
      { navn: 'språk som tekst', verdi: 'Norsk', forventet: 'Norsk' },
      {
        navn: 'flere språk',
        verdi: '["Norsk", "Engelsk"]',
        forventet: 'Norsk, Engelsk',
      },
      {
        navn: 'språk blandet med blanke verdier',
        verdi: '[" ", " Norsk ", "", null, " Engelsk ", " "]',
        forventet: 'Norsk, Engelsk',
      },
    ];

    for (const { navn, verdi, forventet } of språkverdier) {
      test(`${forventet ? 'Viser' : 'Skjuler'} språkfeltet ved ${navn}`, async ({
        page,
      }) => {
        await page.route(
          '**/api/stilling/rekrutteringsbistandstilling/minStilling',
          async (route) => {
            const respons = await route.fetch();
            const data = StillingDataSchema.parse(await respons.json());
            data.stilling.properties = {
              ...data.stilling.properties,
              workLanguage: verdi,
            };
            await route.fulfill({ response: respons, json: data });
          },
        );

        await gotoApp(page, '/stilling/minStilling');
        await page.getByRole('tab', { name: 'Om stillingen' }).click();

        const omJobben = page.getByTestId('om-stillingen');
        await expect(
          omJobben.getByRole('heading', { name: 'Om jobben' }),
        ).toBeVisible();
        await expect(omJobben.locator('svg')).toHaveCount(forventet ? 8 : 7);
        await expect(omJobben.getByText(/^Søknadsfrist /)).toBeVisible();
        if (forventet) {
          await expect(
            omJobben.getByText(forventet, { exact: true }),
          ).toBeVisible();
        }
      });
    }
  });

  test.describe('Min stilling', () => {
    test.beforeEach(async ({ page }) => {
      await gotoApp(page, '/stilling/minStilling');
    });

    test('Viser Om stillingen-tab', async ({ page }) => {
      await expect(
        page.getByRole('tab', { name: 'Om stillingen' }),
      ).toBeVisible();
    });

    test('Viser Jobbsøkere-tab med antall', async ({ page }) => {
      await expect(
        page.getByRole('tab', { name: 'Jobbsøkere (300)' }),
      ).toBeVisible();
    });

    for (const { enhet, viewport, mobil } of [
      {
        enhet: 'desktop',
        viewport: { width: 1280, height: 900 },
        mobil: false,
      },
      {
        enhet: 'mobil',
        viewport: { width: 375, height: 800 },
        mobil: true,
      },
    ]) {
      test(`Filtrerer på aldersgruppe på ${enhet}`, async ({ page }) => {
        await page.setViewportSize(viewport);

        const erKandidatlistekall = (request: {
          method: () => string;
          url: () => string;
        }) =>
          request.method() === 'POST' &&
          new URL(request.url()).pathname.endsWith('/kandidater');

        let fixtureMal: JobbSøkerDTO | undefined;
        await page.route(
          /\/veileder\/stilling\/[^/]+\/kandidater(?:\?.*)?$/,
          async (route) => {
            const response = await route.fetch();
            const data =
              (await response.json()) as KandidatlisteKandidaterResponseDTO;
            fixtureMal ??= data.kandidatPersoner.find(({ kandidat }) =>
              Boolean(kandidat),
            );

            const body = route.request().postDataJSON();
            if (!body.aldersgruppe?.length && !body.fritekst) {
              await route.fulfill({ response, json: data });
              return;
            }

            if (!fixtureMal?.kandidat) {
              throw new Error('Mangler synlig kandidat som testfixture');
            }

            const fixturePersoner = [
              {
                gruppe: 'UNDER_30',
                person: {
                  ...fixtureMal,
                  formidlingerAvUsynligKandidat: null,
                  kandidat: {
                    ...fixtureMal.kandidat,
                    kandidatId: 'aldersfilter-under-30',
                    kandidatnr: 'aldersfilter-under-30',
                    fornavn: 'Under30Fixture',
                    etternavn: 'AldersgruppeTest',
                    fodselsdato: '2000-01-16',
                    arkivert: false,
                    arkivertTidspunkt: null,
                    arkivertAv: null,
                  },
                },
              },
              {
                gruppe: 'OVER_30',
                person: {
                  ...fixtureMal,
                  formidlingerAvUsynligKandidat: null,
                  kandidat: {
                    ...fixtureMal.kandidat,
                    kandidatId: 'aldersfilter-over-30',
                    kandidatnr: 'aldersfilter-over-30',
                    fornavn: 'Over30Fixture',
                    etternavn: 'AldersgruppeTest',
                    fodselsdato: '1996-01-15',
                    arkivert: false,
                    arkivertTidspunkt: null,
                    arkivertAv: null,
                  },
                },
              },
            ];
            const grupper = body.aldersgruppe ?? [];
            const treff =
              body.fritekst && body.fritekst !== 'AldersgruppeTest'
                ? []
                : fixturePersoner
                    .filter(
                      ({ gruppe }) =>
                        grupper.length === 0 || grupper.includes(gruppe),
                    )
                    .map(({ person }) => person);

            await route.fulfill({
              response,
              json: {
                ...data,
                totaltAntallKandidater: treff.length,
                kandidatPersoner: treff,
                antallPerKategoriPerFilter: {
                  ...data.antallPerKategoriPerFilter,
                  aldersgruppe: {
                    UNDER_30: 1,
                    OVER_30: 1,
                  },
                },
              },
            });
          },
        );

        await page.getByRole('tab', { name: /Jobbsøkere/ }).click();
        const side2Kall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          const url = new URL(request.url());
          return url.searchParams.get('side') === '2';
        });
        await page.getByRole('button', { name: 'Neste side' }).click();
        const side2Forespørsel = await side2Kall;
        expect(side2Forespørsel.postDataJSON()).toEqual({
          visSlettede: false,
        });
        await expect(page.getByText(/^26-50 av \d+$/)).toBeVisible();

        const velgAldersgruppe = async (label: 'Under 30' | 'Over 30') => {
          if (mobil) {
            const panel = page.getByRole('dialog', { name: 'Filtrer' });
            if (!(await panel.isVisible())) {
              await page.getByRole('button', { name: 'Filtrer' }).click();
            }
            await panel.getByRole('checkbox', { name: label }).check();
          } else {
            const checkbox = page.getByRole('checkbox', { name: label });
            if (!(await checkbox.isVisible())) {
              await page.getByRole('button', { name: 'Aldersgruppe' }).click();
            }
            await checkbox.check();
          }
        };

        const under30Kall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          const body = request.postDataJSON();
          return body.aldersgruppe?.length === 1;
        });
        await velgAldersgruppe('Under 30');
        const under30Forespørsel = await under30Kall;
        expect(new URL(under30Forespørsel.url()).searchParams.get('side')).toBe(
          '1',
        );
        expect(under30Forespørsel.postDataJSON()).toEqual({
          visSlettede: false,
          aldersgruppe: ['UNDER_30'],
        });

        const beggeAldersgrupperKall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          const grupper = request.postDataJSON().aldersgruppe;
          return grupper?.length === 2;
        });
        await velgAldersgruppe('Over 30');
        if (mobil) {
          const panel = page.getByRole('dialog', { name: 'Filtrer' });
          await panel.getByRole('button', { name: 'Close' }).click();
          await expect(panel).toBeHidden();
        } else {
          await page.keyboard.press('Escape');
          await expect(
            page.getByRole('checkbox', { name: 'Over 30' }),
          ).toBeHidden();
        }
        const beggeAldersgrupperForespørsel = await beggeAldersgrupperKall;
        expect(beggeAldersgrupperForespørsel.postDataJSON()).toEqual({
          visSlettede: false,
          aldersgruppe: ['UNDER_30', 'OVER_30'],
        });
        const under30Kandidat = page.getByRole('link', {
          name: /Under30Fixture/,
        });
        const over30Kandidat = page.getByRole('link', {
          name: /Over30Fixture/,
        });
        await expect(under30Kandidat).toBeVisible();
        await expect(over30Kandidat).toBeVisible();

        const søkefelt = page.getByRole('searchbox', { name: 'Kandidatsøk' });
        const fixtureSøkKall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          const body = request.postDataJSON();
          return body.fritekst === 'AldersgruppeTest';
        });
        await søkefelt.fill('AldersgruppeTest');
        await søkefelt.press('Enter');
        const fixtureSøkForespørsel = await fixtureSøkKall;
        expect(fixtureSøkForespørsel.postDataJSON()).toEqual({
          fritekst: 'AldersgruppeTest',
          visSlettede: false,
          aldersgruppe: ['UNDER_30', 'OVER_30'],
        });

        const bareOver30Kall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          const grupper = request.postDataJSON().aldersgruppe;
          return grupper?.length === 1 && grupper[0] === 'OVER_30';
        });
        await page
          .getByRole('button', { name: 'Under 30 slett', exact: true })
          .click();
        const bareOver30Forespørsel = await bareOver30Kall;
        expect(bareOver30Forespørsel.postDataJSON()).toEqual({
          fritekst: 'AldersgruppeTest',
          visSlettede: false,
          aldersgruppe: ['OVER_30'],
        });
        await expect(under30Kandidat).toHaveCount(0);
        await expect(over30Kandidat).toBeVisible();

        const utenAldersgruppeKall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          const body = request.postDataJSON();
          return (
            body.fritekst === 'AldersgruppeTest' && !('aldersgruppe' in body)
          );
        });
        await page
          .getByRole('button', { name: 'Over 30 slett', exact: true })
          .click();
        const utenAldersgruppeForespørsel = await utenAldersgruppeKall;
        expect(utenAldersgruppeForespørsel.postDataJSON()).toEqual({
          fritekst: 'AldersgruppeTest',
          visSlettede: false,
        });

        const tomtTreffKall = page.waitForRequest((request) => {
          if (!erKandidatlistekall(request)) return false;
          return request.postDataJSON().fritekst === 'IngenTreff';
        });
        await søkefelt.fill('IngenTreff');
        await søkefelt.press('Enter');
        const tomtTreffForespørsel = await tomtTreffKall;
        expect(tomtTreffForespørsel.postDataJSON()).toEqual({
          fritekst: 'IngenTreff',
          visSlettede: false,
        });
        await expect(page.getByText('0-0 av 0')).toBeVisible();
      });
    }

    test('Viser kandidathandlinger', async ({ page }) => {
      await expect(page.getByText('Finn og foreslå jobbsøkere')).toBeVisible();
      await expect(
        page.getByText('Legg til jobbsøkere', { exact: true }),
      ).toBeVisible();
    });

    test('Viser Skriv ut-knapp', async ({ page }) => {
      await expect(
        page.getByRole('button', { name: 'Skriv ut' }),
      ).toBeVisible();
    });

    test('Viser Om jobben-seksjon', async ({ page }) => {
      await page.getByRole('tab', { name: 'Om stillingen' }).click();
      await expect(
        page.getByRole('heading', { name: 'Om jobben' }),
      ).toBeVisible();
    });

    tilgjengelighetstest(test, { utvidet: true, mørkModus: slåPåMørkModus });
    visMørkModus('om-stillingen');
  });

  test.describe('Ikke min stilling', () => {
    test.beforeEach(async ({ page }) => {
      await gotoApp(page, '/stilling/internStilling');
    });

    test('Viser Om stillingen-tab', async ({ page }) => {
      await expect(
        page.getByRole('tab', { name: 'Om stillingen' }),
      ).toBeVisible();
    });

    test('Viser kandidathandlinger', async ({ page }) => {
      await expect(page.getByText('Finn og foreslå jobbsøkere')).toBeVisible();
      await expect(
        page.getByText('Legg til jobbsøkere', { exact: true }),
      ).toBeVisible();
    });

    test('Viser stillingsinnhold', async ({ page }) => {
      await expect(
        page.getByRole('button', { name: 'Skriv ut' }),
      ).toBeVisible();
      await expect(page.getByText('Organisasjonsnummer')).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Om jobben' }),
      ).toBeVisible();
    });

    test('Skjuler eier-handlinger', async ({ page }) => {
      await expect(
        page.getByRole('tab', { name: 'Jobbsøkere', exact: true }),
      ).toBeHidden();
      await expect(page.getByRole('button', { name: 'Rediger' })).toBeHidden();
    });
  });

  test.describe('Avvist stilling', () => {
    test('Viser "Stilling avvist"-alert for stilling med status REJECTED', async ({
      page,
    }) => {
      await gotoApp(page, '/stilling/avvistEksternStilling');

      const main = page.locator('main');
      await expect(
        main.getByRole('heading', { name: 'Stilling avvist' }),
      ).toBeVisible();
      await expect(
        main.getByText(
          'Denne stillingen er avvist av Nav og vil ikke synes på arbeidsplassen.no.',
        ),
      ).toBeVisible();
    });

    test('Viser ikke "Stilling avvist"-alert for stilling med status ACTIVE', async ({
      page,
    }) => {
      await gotoApp(page, '/stilling/publisertStilling');

      const main = page.locator('main');
      await expect(
        main.getByRole('heading', { name: 'Advarsel: Stilling avvist' }),
      ).toBeHidden();
    });
  });

  test.describe('Ugyldig stilling', () => {
    test('Viser "Ugyldig stilling"-alert når organisasjonsnummer mangler', async ({
      page,
    }) => {
      await gotoApp(page, '/stilling/ugyldigStilling');

      const main = page.locator('main');
      await expect(
        main.getByRole('heading', { name: 'Feil: Ugyldig stilling' }),
      ).toBeVisible();
      await expect(
        main.getByText(
          'Denne stillingen er ikke gyldig da det er en intern stilling som mangler organisasjonsnummer.',
        ),
      ).toBeVisible();
    });

    test('Viser ikke "Ugyldig stilling"-alert for gyldig publisert stilling', async ({
      page,
    }) => {
      await gotoApp(page, '/stilling/publisertStilling');

      const main = page.locator('main');
      await expect(
        main.getByRole('heading', { name: 'Ugyldig stilling' }),
      ).toBeHidden();
    });
  });
});
