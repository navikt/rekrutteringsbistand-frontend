import {
  expect,
  lagringsstatus,
  registrerOppmøte,
  test,
  åpneRomOgRotasjon,
  åpneTreffgjennomføring,
} from './oppsett';
import { gotoApp } from '@/tests/gotoApp';
import type { Page } from '@playwright/test';

test('rask av og på kølegges for samme person uten å miste siste valg', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page);
  const rad = page
    .getByRole('region', { name: 'Oppmøte', exact: true })
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  const valg = rad.getByRole('checkbox');
  const romtag = rad.getByText(/^Rom \d+$/);
  await expect(romtag).toBeVisible();
  let slippLagring!: () => void;
  const vent = new Promise<void>((resolve) => {
    slippLagring = resolve;
  });
  const valgTilServer: boolean[] = [];
  await page.route('**/treffgjennomforing/oppmote', async (route) => {
    valgTilServer.push(route.request().postDataJSON().møtt);
    if (valgTilServer.length === 1) await vent;
    await route.continue();
  });
  try {
    await valg.uncheck();
    await valg.check();
    await expect(valg).toBeChecked();
    await expect.poll(() => valgTilServer).toEqual([false]);
    // Rommet er ikke kjent før lagringen er ferdig, så det gamle vises ikke.
    await expect(romtag).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Gå til rom og rotasjon' }),
    ).toBeDisabled();
  } finally {
    slippLagring();
  }
  await expect(lagringsstatus(page, 'Oppmøte')).toContainText('Lagret');
  expect(valgTilServer).toEqual([false, true]);
  await expect(romtag).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Gå til rom og rotasjon' }),
  ).toBeEnabled();
  await expect(valg).toBeFocused();
  await page.reload();
  await expect(valg).toBeChecked();
});

test('oppdaterer oppmøte fra WorkOp-oversikten og viser oppmøtestatus i jobbsøkerlisten', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page);

  const oppmøte = page.getByRole('region', { name: 'Oppmøte' });
  const mariusOppmøte = oppmøte
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  const arbeidsgivere = page.getByRole('region', { name: 'Arbeidsgivere' });

  await expect(oppmøte.getByText('20 møtt av 30 påmeldte')).toBeVisible();
  await expect(arbeidsgivere.getByText('5 arbeidsgivere deltar')).toBeVisible();

  const mariusCheckbox = mariusOppmøte.getByRole('checkbox');
  await expect(mariusCheckbox).toBeChecked();
  await mariusCheckbox.uncheck();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(oppmøte.getByText('19 møtt av 30 påmeldte')).toBeVisible();
  await expect(mariusCheckbox).not.toBeChecked();

  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();
  const mariusRad = page
    .locator('li')
    .filter({ hasText: 'Etternavn01, Marius' });
  await expect(mariusRad.getByText('Møtt opp', { exact: true })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  await expect(oppmøte.getByText('19 møtt av 30 påmeldte')).toBeVisible();
  await mariusOppmøte.getByRole('checkbox').check();
  await expect(oppmøte.getByText('20 møtt av 30 påmeldte')).toBeVisible();
  await expect(mariusOppmøte.getByRole('checkbox')).toBeChecked();

  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();
  await expect(mariusRad.getByText('Møtt opp', { exact: true })).toBeVisible();
});

test('har ingen oppmøtehandlinger i jobbsøkerlisten', async ({ page }) => {
  await gotoApp(page, '/rekrutteringstreff/workop');
  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();

  await page.getByRole('button', { name: 'Saksmeny' }).first().click();
  await expect(
    page.getByRole('menuitem', { name: /Registrer oppmøte|Fjern oppmøte/ }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  const valgbare = page.getByRole('checkbox', {
    name: /Velg kandidat/,
    disabled: false,
  });
  await valgbare.nth(0).check();
  await valgbare.nth(1).check();
  await expect(
    page.getByRole('button', { name: /Marker som møtt|Fjern oppmøte/ }),
  ).toHaveCount(0);
});

test('blokkerer fjerning av oppmøte for jobbsøker med registreringer', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await page.getByRole('button', { name: 'Neste', exact: true }).click();

  const interessestatus = page
    .getByRole('region', { name: 'Interesse' })
    .locator('[data-autolagringsstatus]');
  await expect(interessestatus).toContainText('Lagret');
  await page
    .getByRole('checkbox', { name: /Marius Etternavn01 Eksempelbakeriet AS/ })
    .click();
  await expect(interessestatus).toContainText('Lagret');

  await page.getByRole('button', { name: 'Oppmøte', exact: true }).click();
  const oppmøte = page.getByRole('region', { name: 'Oppmøte' });
  const marius = oppmøte
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  const mariusCheckbox = marius.getByRole('checkbox');

  await expect(mariusCheckbox).toBeDisabled();
  await expect(mariusCheckbox).toBeChecked();
  await expect(oppmøte.getByText('20 møtt av 30 påmeldte')).toBeVisible();

  await marius.locator('span[tabindex="0"]').hover();
  await expect(
    page.getByText(
      'Kan ikke fjerne oppmøte fordi jobbsøkeren har 1 registrert interesse. Nullstill disse først.',
    ),
  ).toBeVisible();
});

test('beholder oppmøtet ved lagringsfeil og tillater et nytt forsøk', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page);
  const oppmøte = page.getByRole('region', { name: 'Oppmøte' });
  const rad = oppmøte
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  const neste = page.getByRole('button', { name: 'Gå til rom og rotasjon' });
  let slippLagring!: () => void;
  const vent = new Promise<void>((resolve) => {
    slippLagring = resolve;
  });
  await page.route('**/treffgjennomforing/oppmote', async (route) => {
    await vent;
    await route.fulfill({ status: 500, json: { feil: 'Testfeil' } });
  });
  try {
    await rad.getByRole('checkbox').click();
    await expect(neste).toBeDisabled();
  } finally {
    slippLagring();
  }
  await expect(
    rad.getByText(/Vi kunne ikke bekrefte oppmøteendringen/),
  ).toBeVisible();
  await expect(neste).toBeEnabled();
  await expect(rad.getByRole('checkbox')).toBeChecked();
  await expect(oppmøte.getByText('20 møtt av 30 påmeldte')).toBeVisible();
  await page.unroute('**/treffgjennomforing/oppmote');
  await rad.getByRole('checkbox').click();
  await expect(oppmøte.getByText('19 møtt av 30 påmeldte')).toBeVisible();
  await page.reload();
  await expect(oppmøte.getByText('19 møtt av 30 påmeldte')).toBeVisible();
  await expect(rad.getByRole('checkbox')).not.toBeChecked();
});

test('lar ikke svaret endres så lenge jobbsøkeren er registrert som møtt', async ({
  page,
}) => {
  await gotoApp(page, '/rekrutteringstreff/workop');
  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();

  const endreSvarValg = page.getByRole('menuitem', { name: 'Endre svar' });

  const åpneSaksmeny = async (navn: string) => {
    await page
      .locator('li')
      .filter({ hasText: navn })
      .getByRole('button', { name: 'Saksmeny' })
      .click();
  };

  // Jonathan har svart ja og er møtt
  await åpneSaksmeny('Etternavn05, Jonathan');
  await expect(endreSvarValg).toHaveAttribute('aria-disabled', 'true');
  await expect(endreSvarValg).toHaveAccessibleDescription(
    'Fjern oppmøtet under Treffgjennomføring før du endrer svaret',
  );
  await page.keyboard.press('Escape');

  // Fjern oppmøtet i Treffgjennomføring
  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  const oppmøte = page.getByRole('region', { name: 'Oppmøte' });
  const jonathanOppmøte = oppmøte
    .getByRole('listitem')
    .filter({ hasText: 'Jonathan Etternavn05' });
  await jonathanOppmøte.getByRole('checkbox').uncheck();
  await expect(oppmøte.getByText('19 møtt av 30 påmeldte')).toBeVisible();

  // Jonathan har svart ja, så svaret skal kunne endres når oppmøtet er fjernet
  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();
  await åpneSaksmeny('Etternavn05, Jonathan');
  await expect(endreSvarValg).toBeVisible();
  await expect(endreSvarValg).not.toHaveAttribute('aria-disabled');
});

test('usynlige vises med navn, men uten fødselsnummer', async ({ page }) => {
  await page.route(
    '**/workop/treffgjennomforing-og-oppfolging/jobbsokere',
    async (route) => {
      const respons = await route.fetch();
      const json = await respons.json();
      json.jobbsøkere = json.jobbsøkere.map(
        (person: { fornavn: string | null; etternavn: string | null }) =>
          `${person.fornavn} ${person.etternavn}` === 'Marius Etternavn01'
            ? { ...person, fødselsnummer: null }
            : person,
      );
      await route.fulfill({ response: respons, json });
    },
  );
  await åpneTreffgjennomføring(page);

  const rader = page
    .getByRole('region', { name: 'Oppmøte', exact: true })
    .getByRole('listitem');
  await expect(rader.filter({ hasText: 'Marius Etternavn01' })).toContainText(
    'Ikke tilgjengelig',
  );
  await expect(
    rader.filter({ hasText: 'Marius Etternavn01' }),
  ).not.toContainText('f.nr.');
  await expect(rader.filter({ hasText: 'f.nr.' }).first()).toBeVisible();
});

test('viser rommet jobbsøkeren er fordelt til når oppmøtet er registrert på WorkOp', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page);
  const oppmøte = page.getByRole('region', { name: 'Oppmøte', exact: true });
  const rad = oppmøte
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  const valg = rad.getByRole('checkbox');
  const romtag = rad.getByText(/^Rom \d+$/);

  await expect(romtag).toBeVisible();
  const rom = await romtag.innerText();
  // Rommet leses opp sammen med avkrysningen, ikke bare vist visuelt.
  await expect(valg).toHaveAccessibleDescription(rom);

  await valg.uncheck();
  await expect(lagringsstatus(page, 'Oppmøte')).toContainText('Lagret');
  await expect(romtag).toHaveCount(0);
  await expect(valg).not.toHaveAttribute('aria-describedby');

  // Rommet han forlot har nå færrest, så han får det samme rommet igjen.
  await valg.check();
  await expect(lagringsstatus(page, 'Oppmøte')).toContainText('Lagret');
  await expect(romtag).toHaveText(rom);
  await page.reload();
  await expect(romtag).toHaveText(rom);

  // Rom finnes fra første oppmøte, men interesse krever lagret møteoppsett.
  const url = new URL(page.url());
  url.searchParams.set('visSteg', '3');
  await page.goto(url.toString());
  await expect(page.locator('[aria-current="step"]')).toHaveText(
    /Rom og rotasjon/,
  );
  await expect(
    page.getByRole('button', { name: 'Opprett møteplan' }),
  ).toBeVisible();
});

test('viser ikke rom ved oppmøte på treff som ikke er WorkOp', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page, 'publisert');
  await registrerOppmøte(page, 'Etternavn01');
  const oppmøte = page.getByRole('region', { name: 'Oppmøte', exact: true });
  await expect(lagringsstatus(page, 'Oppmøte')).toContainText('Lagret');
  await expect(
    oppmøte.getByRole('listitem').filter({ hasText: 'Etternavn01' }),
  ).toHaveCount(1);
  await expect(oppmøte.getByText(/^Rom \d+$/)).toHaveCount(0);
});

const arbeidsgiverkort = (page: Page) =>
  page
    .getByRole('region', { name: 'Arbeidsgivere', exact: true })
    .getByRole('listitem');

test('viser startrommet til hver arbeidsgiver fra første innsjekk på WorkOp', async ({
  page,
}) => {
  // Mocken har allerede fremmøtte på WorkOp. Svaret tømmes til første
  // innsjekk, slik backend svarer før noen har møtt.
  let førInnsjekk = true;
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/oppmote')) {
      førInnsjekk = false;
    }
  });
  await page.route(
    '**/workop/treffgjennomforing-og-oppfolging',
    async (route) => {
      if (route.request().method() !== 'GET' || !førInnsjekk) {
        return route.fallback();
      }
      const svar = await route.fetch();
      const gjennomføring = await svar.json();
      await route.fulfill({
        response: svar,
        json: {
          ...gjennomføring,
          oppmøte: [],
          rom: [],
          arbeidsgiverRekkefølge: [],
        },
      });
    },
  );

  await åpneTreffgjennomføring(page);
  await expect(arbeidsgiverkort(page)).toHaveCount(5);
  await expect(page.getByText(/^Starter i /)).toHaveCount(0);

  await registrerOppmøte(page, 'Etternavn01');
  await expect(lagringsstatus(page, 'Oppmøte')).toContainText('Lagret');
  await expect(arbeidsgiverkort(page)).toHaveText([
    /Eksempelbakeriet AS.*Starter i Rom 1$/,
    /Prøvetorget Handel AS.*Starter i Rom 2$/,
    /Testfjord Verksted AS.*Starter i Rom 3$/,
    /Demolunden AS.*Starter i Rom 4$/,
    /Fiktivfjell Transport AS.*Starter i Rom 5$/,
  ]);
});

test('startrommene på oppmøtesiden følger med når en arbeidsgiver slettes', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page);
  await expect(arbeidsgiverkort(page).nth(1)).toContainText(
    'Prøvetorget Handel AS',
  );

  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  await page.getByRole('button', { name: 'Slett', exact: true }).nth(1).click();
  const dialog = page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  await expect(arbeidsgiverkort(page)).toHaveText([
    /Eksempelbakeriet AS.*Starter i Rom 1$/,
    /Testfjord Verksted AS.*Starter i Rom 2$/,
    /Demolunden AS.*Starter i Rom 3$/,
    /Fiktivfjell Transport AS.*Starter i Rom 4$/,
  ]);
});

test('viser ikke startrom for arbeidsgivere på treff som ikke er WorkOp', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page, 'publisert');
  await registrerOppmøte(page, 'Etternavn01');
  await expect(lagringsstatus(page, 'Oppmøte')).toContainText('Lagret');
  await expect(
    page.getByRole('heading', { name: 'Arbeidsgivere', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/^Starter i /)).toHaveCount(0);
});
