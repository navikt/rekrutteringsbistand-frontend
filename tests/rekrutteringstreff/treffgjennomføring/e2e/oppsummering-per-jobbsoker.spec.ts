import { expect, test, åpneVurdering } from './oppsett';
import { gotoApp } from '@/tests/gotoApp';
import type { Page } from '@playwright/test';

const PÅMELDT_UTEN_OPPMØTE = {
  personTreffId: 'test-pameldt-uten-oppmote',
  fornavn: 'Testperson',
  etternavn: 'Påmeldt',
  status: 'SVART_JA',
  fødselsnummer: 'TEST-ID-PAMELDT',
};

/**
 * Uten formidlinger, slik at interesser uten vurdering ikke blir til
 * registreringer. Listen over påmeldte som ikke møtte, er én syntetisk person.
 */
const medKontrollerteData = async (page: Page) => {
  await page.route('**/formidling/liste/**', (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(
    '**/treffgjennomforing-og-oppfolging/jobbsokere',
    async (route) => {
      const body = route.request().postDataJSON() as { status?: string[] };
      if (!body?.status?.includes('SVART_JA')) return route.fallback();
      return route.fulfill({
        json: {
          totalt: 1,
          side: 1,
          antallPerStatus: { SVART_JA: 1 },
          jobbsøkere: [PÅMELDT_UTEN_OPPMØTE],
        },
      });
    },
  );
};

const tabellPerJobbsøker = (page: Page) =>
  page
    .getByRole('region', { name: 'Per jobbsøker' })
    .getByRole('table', { name: /per jobbsøker/ });

const åpneJobbsøker = async (page: Page, navn: string) => {
  const knapp = tabellPerJobbsøker(page).getByRole('button', {
    name: new RegExp(`${navn}$`),
  });
  await knapp.click();
  const dialog = page.getByRole('dialog', {
    name: new RegExp(`^Oppsummering for .*${navn}$`),
  });
  await expect(dialog).toBeVisible();
  return { knapp, dialog };
};

const lukk = async (page: Page, knapp: ReturnType<Page['getByRole']>) => {
  // Knappen i bunnen av dialogen, ikke krysset i toppen.
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Lukk', exact: true })
    .last()
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(knapp).toBeFocused();
};

test('tabellen per jobbsøker åpner utskrift for én jobbsøker om gangen', async ({
  page,
}) => {
  await medKontrollerteData(page);
  await åpneVurdering(page);

  const arbeidsgiver = page.getByRole('region', {
    name: 'Eksempelbakeriet AS',
  });
  const mariusRad = arbeidsgiver
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  const lagring = page.waitForResponse('**/oppfolging/vurderinger');
  await mariusRad
    .getByRole('combobox', { name: 'Vurdering' })
    .selectOption('AKTUELL');
  expect((await lagring).ok()).toBeTruthy();

  await page.getByRole('button', { name: 'Neste', exact: true }).click();

  // Det finnes ingen utskrift av alle jobbsøkerne.
  await expect(
    page.getByRole('button', { name: 'Oppsummering per jobbsøker' }),
  ).toHaveCount(0);

  const tabell = tabellPerJobbsøker(page);
  const mariusTabellrad = tabell
    .getByRole('row')
    .filter({ hasText: 'Marius Etternavn01' });
  await expect(mariusTabellrad.getByRole('rowheader')).toHaveText(
    /Marius Etternavn01$/,
  );
  await expect(mariusTabellrad.getByRole('cell')).toHaveText([
    '1',
    '0',
    '0',
    '0',
    '0',
  ]);

  const marius = await åpneJobbsøker(page, 'Marius Etternavn01');
  await expect(
    marius.dialog
      .getByText('Inneholder personopplysninger. Makuleres etter bruk.')
      .first(),
  ).toBeVisible();
  await expect(
    marius.dialog.getByRole('button', { name: 'Skriv ut' }),
  ).toBeEnabled();
  await expect(marius.dialog.getByRole('heading', { level: 2 })).toHaveText([
    /Marius Etternavn01$/,
  ]);
  await expect(
    marius.dialog.getByText('Aktuell: 1', { exact: true }),
  ).toBeVisible();
  await expect(
    marius.dialog.getByRole('list', {
      name: 'Vurderinger av Marius Etternavn01',
    }),
  ).toContainText('Eksempelbakeriet AS');
  await expect(marius.dialog).not.toContainText('Emilie');
  await expect(marius.dialog).not.toContainText('Påmeldt, men møtte ikke');
  await lukk(page, marius.knapp);

  // Emilie fikk intervju hos Eksempelbakeriet, men er ikke vurdert.
  const emilie = await åpneJobbsøker(page, 'Emilie Etternavn02');
  await expect(
    emilie.dialog.getByText('Satt opp til intervju, ikke vurdert'),
  ).toBeVisible();
  await expect(
    emilie.dialog.getByText('Aktuell: 0', { exact: true }),
  ).toBeVisible();
  await expect(
    emilie.dialog.getByText('Ingen vurderinger registrert'),
  ).toHaveCount(0);
  await lukk(page, emilie.knapp);

  const påmeldte = page.getByRole('region', {
    name: 'Påmeldt, men møtte ikke',
  });
  await expect(påmeldte.getByRole('listitem')).toHaveText([
    'Testperson Påmeldt',
  ]);
  await expect(påmeldte.getByRole('button')).toHaveCount(0);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('WorkOp-treffet med ferdige intervjuer åpner rett på oppsummeringen, også etter ny sidelasting', async ({
  page,
}) => {
  await gotoApp(
    page,
    '/rekrutteringstreff/workop-ferdig?visFane=treffgjennomforing&visSteg=6',
  );
  const tabell = tabellPerJobbsøker(page);
  await expect(tabell).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/[?&]visSteg=6(?:&|$)/);

  await expect(tabell.getByRole('rowheader')).toHaveText([
    '8. Anders Etternavn08',
    '2. Emilie Etternavn02',
    '4. Håkon Etternavn04',
    '5. Jonathan Etternavn05',
    '11. Kari Etternavn17',
    '9. Kristine Etternavn09',
    '6. Lise Etternavn06',
    '1. Marius Etternavn01',
    '7. Nina Etternavn07',
    '10. Nora Etternavn10',
    '3. Oscar Fredrik Aleksander Etternavn03',
  ]);
  await expect(
    tabell
      .getByRole('row')
      .filter({ hasText: 'Marius Etternavn01' })
      .getByRole('cell')
      .last(),
  ).toHaveText('1');
  await expect(
    page
      .getByRole('region', { name: 'Påmeldt, men møtte ikke' })
      .getByRole('listitem'),
  ).toHaveCount(3);

  const marius = await åpneJobbsøker(page, 'Marius Etternavn01');
  await expect(marius.dialog.getByRole('heading', { level: 2 })).toHaveText([
    '1. Marius Etternavn01',
  ]);
  await expect(marius.dialog).toContainText('Godt inntrykk');
  await expect(marius.dialog).toContainText('Har fått jobbtilbud');
  await expect(marius.dialog).toContainText('Formidlet');
  await lukk(page, marius.knapp);

  const lise = await åpneJobbsøker(page, 'Lise Etternavn06');
  await expect(
    lise.dialog.getByText('Ønsket å møte, fikk ikke intervju'),
  ).toBeVisible();
  await expect(
    lise.dialog.getByText('Satt opp til intervju, ikke vurdert'),
  ).toBeVisible();
  await expect(lise.dialog).not.toContainText('Marius');
  await lukk(page, lise.knapp);

  const nina = await åpneJobbsøker(page, 'Nina Etternavn07');
  await expect(
    nina.dialog.getByText('Ingen vurderinger registrert'),
  ).toBeVisible();
});

test('tabellen per arbeidsgiver åpner utskrift for én arbeidsgiver om gangen', async ({
  page,
}) => {
  await gotoApp(
    page,
    '/rekrutteringstreff/workop-ferdig?visFane=treffgjennomforing&visSteg=6',
  );
  const knapp = page
    .getByRole('region', { name: 'Per arbeidsgiver' })
    .getByRole('table')
    .getByRole('button', { name: 'Eksempelbakeriet AS' });
  await knapp.click();
  const dialog = page.getByRole('dialog', {
    name: 'Oppsummering for Eksempelbakeriet AS',
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Skriv ut' })).toBeEnabled();

  const vurderinger = dialog.getByRole('list', {
    name: 'Vurderinger hos Eksempelbakeriet AS',
  });
  const marius = vurderinger
    .getByRole('listitem')
    .filter({ hasText: 'Marius Etternavn01' });
  await expect(marius).toContainText('Aktuell');
  await expect(marius).toContainText('Formidlet');
  await expect(marius).toContainText('Godt inntrykk');
  await expect(dialog.getByText(/^Formidlet: \d+$/)).toBeVisible();
  // Bare én arbeidsgiver i dialogen.
  await expect(dialog.getByRole('region')).toHaveCount(1);

  await lukk(page, knapp);
});
