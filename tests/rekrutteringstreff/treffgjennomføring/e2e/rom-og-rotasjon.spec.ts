import {
  draTil,
  expect,
  lagringsstatus,
  medLangtArbeidsgivernavn,
  test,
  åpneRomOgRotasjon,
  åpneTreffgjennomføring,
} from './oppsett';
import { workOpArbeidsgivere } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/arbeidsgivereMock';
import { TreffgjennomføringSchema } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import type { Page } from '@playwright/test';

const rom = (page: Page, romnummer: number) =>
  page
    .getByRole('region', { name: 'Romfordeling' })
    .getByRole('region', { name: `Rom ${romnummer}`, exact: true });

const hentFordeling = (page: Page) =>
  Promise.all(
    [1, 2, 3, 4, 5].map((nummer) =>
      rom(page, nummer).getByRole('listitem').allTextContents(),
    ),
  );

const flyttMedMeny = async (page: Page, navn: string, målrom: number) => {
  await page
    .getByRole('button', {
      name: `Flytt ${navn} til et annet rom`,
      exact: true,
    })
    .click();
  await page
    .getByRole('menuitem', { name: `Rom ${målrom}`, exact: true })
    .click();
};

test('romoverskriftene viser arbeidsgiveren som starter der, uavhengig av listerekkefølge', async ({
  page,
}) => {
  await page.route('**/treffgjennomforing/moteoppsett', async (route) => {
    const respons = await route.fetch();
    const data = TreffgjennomføringSchema.parse(await respons.json());
    await route.fulfill({
      response: respons,
      json: {
        ...data,
        arbeidsgiverRekkefølge: data.arbeidsgiverRekkefølge.map((rad) => ({
          ...rad,
          førsteRomnummer: data.antallRom + 1 - rad.førsteRomnummer,
        })),
      },
    });
  });
  await åpneRomOgRotasjon(page);
  const arbeidsgivere = workOpArbeidsgivere();
  for (const [indeks, arbeidsgiver] of arbeidsgivere.entries()) {
    const romkort = rom(page, arbeidsgivere.length - indeks);
    await expect(
      romkort.getByText(`Starter her: ${arbeidsgiver.navn}`, { exact: true }),
    ).toBeVisible();
    await expect(romkort).toHaveAccessibleDescription(
      `Starter her: ${arbeidsgiver.navn}`,
    );
  }
});

const åpneRomnavn = async (page: Page) => {
  await page.getByRole('button', { name: 'Endre romnavn' }).click();
  return page.getByRole('dialog', { name: 'Endre romnavn' });
};

test('endrer romnavn, viser dem i romkort, matrise og oppmøte, og tilbakestiller', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const romfordeling = page.getByRole('region', { name: 'Romfordeling' });
  const matrise = page.getByRole('region', { name: 'Hvem er i hvilket rom' });
  const endreknapp = page.getByRole('button', { name: 'Endre romnavn' });
  // 30 tegn uten mellomrom, det bredeste navnet som er tillatt.
  const langt = 'M'.repeat(30);

  let dialog = await åpneRomnavn(page);
  await dialog.getByLabel('Rom 1').fill('fjorden');
  await dialog.getByLabel('Rom 2').fill('Fjorden');
  await dialog.getByLabel('Rom 3').pressSequentially(`${langt}M`);
  await expect(dialog.getByLabel('Rom 3')).toHaveValue(langt);
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();
  await expect(dialog.getByText(/Et annet rom vises allerede/)).toHaveCount(2);
  // Når det ene navnet endres, forsvinner feilen fra begge feltene.
  await dialog.getByLabel('Rom 2').fill('Fjellet');
  await expect(dialog.getByText(/Et annet rom vises allerede/)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();

  await expect(dialog).toBeHidden();
  await expect(endreknapp).toBeFocused();
  await expect(romfordeling).toContainText('Romnavnene er lagret.');
  for (const navn of ['fjorden', 'Fjellet', langt, 'Rom 4']) {
    await expect(
      romfordeling.getByRole('region', { name: navn, exact: true }),
    ).toBeVisible();
    await expect(
      matrise.getByRole('columnheader', { name: navn }).first(),
    ).toBeVisible();
  }
  const romkort = romfordeling.getByRole('region');
  await expect(romkort).toHaveCount(5);
  const utenforKortet = await romkort.evaluateAll(
    (kort) => kort.filter((k) => k.scrollWidth > k.clientWidth + 1).length,
  );
  expect(utenforKortet).toBe(0);

  await romfordeling
    .getByRole('region', { name: 'fjorden' })
    .getByRole('button', { name: /til et annet rom/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Fjellet' }).click();
  await expect(romfordeling).toContainText('er flyttet til Fjellet.');

  await page.getByRole('button', { name: 'Oppmøte', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Oppmøte', exact: true })
      .getByText('Fjellet', { exact: true })
      .first(),
  ).toBeVisible();
  await expect(page.getByText('Starter i fjorden')).toBeVisible();
  await page
    .getByRole('button', { name: 'Rom og rotasjon', exact: true })
    .click();

  dialog = await åpneRomnavn(page);
  await expect(dialog.getByLabel('Rom 1')).toHaveValue('fjorden');
  await dialog.getByLabel('Rom 1').fill('');
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();
  await expect(dialog).toBeHidden();
  await expect(rom(page, 1)).toBeVisible();
});

test('beholder romnavnene brukeren skrev når lagringen feiler', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await page.route('**/treffgjennomforing/romnavn', (route) =>
    route.fulfill({ status: 500, json: { feil: 'Syntetisk lagringsfeil' } }),
  );
  let hentingFeiler = false;
  await page.route('**/workop/treffgjennomforing-og-oppfolging', (route) =>
    hentingFeiler
      ? route.fulfill({ status: 200, json: { feil: 'Ufullstendig svar' } })
      : route.fallback(),
  );
  const dialog = await åpneRomnavn(page);
  const felt = dialog.getByLabel('Rom 1');
  await felt.fill('Fjorden');
  hentingFeiler = true;
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();

  // Steget er sperret, men dialogen kan fortsatt brukes.
  const hentPåNytt = dialog.getByRole('button', { name: 'Hent på nytt' });
  await expect(hentPåNytt).toBeEnabled();
  await expect(felt).toHaveValue('Fjorden');
  hentingFeiler = false;
  await hentPåNytt.click();
  await expect(
    dialog.getByText(/Vi kunne ikke bekrefte at romnavnene ble lagret/),
  ).toBeVisible();
  await expect(felt).toHaveValue('Fjorden');

  await page.unroute('**/treffgjennomforing/romnavn');
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole('region', { name: 'Romfordeling' })
      .getByRole('region', { name: 'Fjorden' }),
  ).toBeVisible();
});

test('påstår ikke at romnavnene ikke ble lagret når antall rom er endret', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const dialog = await åpneRomnavn(page);
  await dialog.getByLabel('Rom 1').fill('Fjorden');
  await page.route('**/treffgjennomforing/romnavn', (route) =>
    route.fulfill({ status: 500, json: { feil: 'Syntetisk tapt svar' } }),
  );
  await page.route(
    '**/workop/treffgjennomforing-og-oppfolging',
    async (route) => {
      const respons = await route.fetch();
      const data = TreffgjennomføringSchema.parse(await respons.json());
      await route.fulfill({
        response: respons,
        json: {
          ...data,
          rom: [...data.rom, { romnummer: 6, navn: null, jobbsøkere: [] }],
        },
      });
    },
  );
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();

  await expect(
    dialog.getByText(/Antall rom er endret, og vi vet ikke om romnavnene/),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Lagre romnavn' }),
  ).toBeDisabled();
});

test('henter romnavnene på nytt når dialogen åpnes, så navn andre har lagret, beholdes', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  let slipp!: () => void;
  const vent = new Promise<void>((resolve) => {
    slipp = resolve;
  });
  // En annen arrangør har gitt rom 1 navn etter at siden ble hentet.
  await page.route(
    '**/workop/treffgjennomforing-og-oppfolging',
    async (route) => {
      await vent;
      const respons = await route.fetch();
      const data = TreffgjennomføringSchema.parse(await respons.json());
      await route.fulfill({
        response: respons,
        json: {
          ...data,
          rom: data.rom.map((ettRom) =>
            ettRom.romnummer === 1 ? { ...ettRom, navn: 'Fjorden' } : ettRom,
          ),
        },
      });
    },
  );

  const dialog = await åpneRomnavn(page);
  try {
    await expect(dialog.getByText('Henter romnavnene.')).toBeVisible();
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
  } finally {
    slipp();
  }
  await expect(dialog.getByLabel('Rom 1')).toHaveValue('Fjorden');
  await dialog.getByLabel('Rom 2').fill('Fjellet');
  const lagring = page.waitForRequest('**/treffgjennomforing/romnavn');
  await dialog.getByRole('button', { name: 'Lagre romnavn' }).click();
  expect((await lagring).postDataJSON().romnavn.slice(0, 2)).toEqual([
    { romnummer: 1, navn: 'Fjorden' },
    { romnummer: 2, navn: 'Fjellet' },
  ]);
  await expect(dialog).toBeHidden();
});

for (const [feil, status] of [
  ['serverfeil', 500],
  ['ufullstendig svar', 200],
] as const) {
  test(`romnavn kan ikke redigeres før de er hentet når hentingen gir ${feil}`, async ({
    page,
  }) => {
    await åpneRomOgRotasjon(page);
    let hentingFeiler = true;
    await page.route('**/workop/treffgjennomforing-og-oppfolging', (route) =>
      hentingFeiler
        ? route.fulfill({ status, json: { feil: 'Syntetisk hentefeil' } })
        : route.fallback(),
    );

    let dialog = await åpneRomnavn(page);
    const hentPåNytt = dialog.getByRole('button', { name: 'Hent på nytt' });
    await expect(hentPåNytt).toBeVisible();
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: 'Lagre romnavn' }),
    ).toHaveCount(0);

    // Resten av steget kan brukes selv om romnavnene ikke kunne hentes.
    await dialog.getByRole('button', { name: 'Avbryt' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Fordel på nytt' }),
    ).toBeEnabled();

    dialog = await åpneRomnavn(page);
    await expect(hentPåNytt).toBeVisible();
    hentingFeiler = false;
    await hentPåNytt.click();
    await expect(dialog.getByLabel('Rom 1')).toBeFocused();
    await expect(
      dialog.getByRole('button', { name: 'Lagre romnavn' }),
    ).toBeEnabled();
  });
}

test('advarer når et romnavn er blitt likt standardnavnet på et annet rom', async ({
  page,
}) => {
  await page.route('**/treffgjennomforing/moteoppsett', async (route) => {
    const respons = await route.fetch();
    const data = TreffgjennomføringSchema.parse(await respons.json());
    await route.fulfill({
      response: respons,
      json: {
        ...data,
        rom: data.rom.map((ettRom) =>
          ettRom.romnummer === 1 ? { ...ettRom, navn: 'rom 2' } : ettRom,
        ),
      },
    });
  });
  await åpneRomOgRotasjon(page);
  await expect(page.getByText('Flere rom vises med samme navn')).toBeVisible();
});

test('validerer møteoppsettet før rom og tidsplan opprettes', async ({
  page,
}) => {
  await åpneTreffgjennomføring(page);
  await page.getByRole('button', { name: 'Gå til rom og rotasjon' }).click();
  await page.getByLabel('Starttidspunkt').fill('');
  await page.getByLabel('Varighet per møte (min)').fill('0');
  await page.getByRole('button', { name: 'Opprett møteplan' }).click();
  await expect(page.getByText('Oppgi et gyldig starttidspunkt.')).toBeVisible();
  await expect(
    page.getByText('Varigheten må være minst 1 minutt.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Romfordeling' })).toHaveCount(
    0,
  );

  await page.getByLabel('Starttidspunkt').fill('10:00');
  await page.getByLabel('Varighet per møte (min)').fill('6');
  const opprett = page
    .getByRole('button')
    .filter({ hasText: 'Opprett møteplan' });
  let slippLagring!: () => void;
  const vent = new Promise<void>((resolve) => {
    slippLagring = resolve;
  });
  await page.route('**/treffgjennomforing/moteoppsett', async (route) => {
    await vent;
    await route.continue();
  });
  try {
    await opprett.click();
    await expect(opprett).toBeDisabled();
    await expect(page.getByLabel('Starttidspunkt')).toBeDisabled();
    await expect(page.getByLabel('Varighet per møte (min)')).toBeDisabled();
  } finally {
    slippLagring();
  }
  await expect(
    page.getByText(
      '5 runder fra 10:00 til 10:30. Hver arbeidsgiver besøker alle rom.',
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Hvem er i hvilket rom' })
      .getByRole('row', { name: /10:00–10:06/ }),
  ).toBeVisible();
  expect((await hentFordeling(page)).flat()).toHaveLength(20);
});

test('låser romhandlinger, utskrift og navigasjon mens møteoppsettet lagres', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await page.getByRole('button', { name: 'Rediger møteoppsett' }).click();
  await page.getByLabel('Starttidspunkt').fill('11:30');
  let slippLagring!: () => void;
  const vent = new Promise<void>((resolve) => {
    slippLagring = resolve;
  });
  await page.route('**/treffgjennomforing/moteoppsett', async (route) => {
    await vent;
    await route.continue();
  });
  try {
    await page.getByRole('button', { name: 'Lagre endringer' }).click();
    await expect(
      page.getByRole('button').filter({ hasText: 'Lagre endringer' }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Neste', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Tilbake', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Oppmøte', exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /^Flytt .* til et annet rom$/ }).first(),
    ).toBeDisabled();
    await expect(
      page
        .getByRole('region', { name: 'Romfordeling' })
        .locator('[draggable="true"]'),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Fordel på nytt', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Utskrift til arbeidsgivere' }),
    ).toBeDisabled();
    await expect(page.getByLabel('Starttidspunkt')).toBeDisabled();
    await expect(page.getByLabel('Varighet per møte (min)')).toBeDisabled();
  } finally {
    slippLagring();
  }
  await expect(
    page.getByText('Møtene starter 11:30', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Neste', exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole('button', { name: 'Oppmøte', exact: true }),
  ).toBeVisible();
});

test('beholder manuelle romplasseringer når møteoppsettet endres', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const navn = await rom(page, 1).getByRole('listitem').first().innerText();
  await flyttMedMeny(page, navn, 2);
  await expect(lagringsstatus(page, 'Romfordeling')).toContainText('Lagret');
  const fordeling = await hentFordeling(page);

  await page.getByRole('button', { name: 'Rediger møteoppsett' }).click();
  await page.getByLabel('Starttidspunkt').fill('11:00');
  await page.getByRole('button', { name: 'Lagre endringer' }).click();
  await expect(
    page.getByText('Møtene starter 11:00', { exact: false }),
  ).toBeVisible();
  expect(await hentFordeling(page)).toEqual(fordeling);
  await page.reload();
  await expect(
    page.getByText('Møtene starter 11:00', { exact: false }),
  ).toBeVisible();
  expect(await hentFordeling(page)).toEqual(fordeling);
});

test('avbryter redigering uten å endre tidene og gir tastaturfokus tilbake', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const rediger = page.getByRole('button', { name: 'Rediger møteoppsett' });
  await rediger.click();
  await expect(page.getByLabel('Starttidspunkt')).toBeFocused();
  await page.getByLabel('Starttidspunkt').fill('13:30');
  await page.getByRole('button', { name: 'Avbryt' }).click();
  await expect(
    page.getByText('Møtene starter 10:00', { exact: false }),
  ).toBeVisible();
  await expect(rediger).toBeFocused();
  await rediger.click();
  await expect(page.getByLabel('Starttidspunkt')).toHaveValue('10:00');
});

test('beholder møteoppsettet i skjemaet ved feil og lar brukeren lagre på nytt', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await page.getByRole('button', { name: 'Rediger møteoppsett' }).click();
  await page.getByLabel('Starttidspunkt').fill('12:30');
  await page.route('**/treffgjennomforing/moteoppsett', (route) =>
    route.fulfill({ status: 500, json: { feil: 'Testfeil' } }),
  );
  await page.getByRole('button', { name: 'Lagre endringer' }).click();
  await expect(
    page.getByText('Kunne ikke lagre møteoppsettet. Prøv igjen.'),
  ).toBeVisible();
  await expect(page.getByLabel('Starttidspunkt')).toHaveValue('12:30');
  await page.unroute('**/treffgjennomforing/moteoppsett');
  await page.getByRole('button', { name: 'Lagre endringer' }).click();
  await expect(
    page.getByText('Møtene starter 12:30', { exact: false }),
  ).toBeVisible();
});

test('flytter med meny og dra-og-slipp, og sperrer navigasjon mens det lagres', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await page.getByRole('button', { name: 'Rediger møteoppsett' }).click();
  const navn = await rom(page, 1).getByRole('listitem').first().innerText();
  const status = lagringsstatus(page, 'Romfordeling');
  let slippLagring!: () => void;
  const vent = new Promise<void>((resolve) => {
    slippLagring = resolve;
  });
  await page.route('**/treffgjennomforing/romfordeling/**', async (route) => {
    await vent;
    await route.continue();
  });
  try {
    await flyttMedMeny(page, navn, 2);
    await expect(status).toContainText('Lagrer');
    await expect(
      rom(page, 1).getByRole('listitem').filter({ hasText: navn }),
    ).toBeVisible();
    await expect(
      rom(page, 2).getByRole('listitem').filter({ hasText: navn }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Lagre endringer' }),
    ).toBeDisabled();
    await expect(page.getByLabel('Starttidspunkt')).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Oppmøte', exact: true }),
    ).toHaveCount(0);
  } finally {
    slippLagring();
  }
  await expect(status).toContainText('Lagret');
  await expect(
    rom(page, 2).getByRole('listitem').filter({ hasText: navn }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Flytt ${navn} til et annet rom` }),
  ).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Oppmøte', exact: true }),
  ).toBeVisible();
  await page.unroute('**/treffgjennomforing/romfordeling/**');
  await expect(
    page.getByRole('button', { name: 'Lagre endringer' }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();

  await draTil(
    rom(page, 2)
      .getByRole('listitem')
      .filter({ hasText: navn })
      .locator('[draggable="true"]'),
    rom(page, 3),
    async () => {
      await expect(
        rom(page, 3).getByRole('listitem').filter({ hasText: navn }),
      ).toBeVisible();
    },
  );
  await expect(status).toContainText('Lagret');
  // Raden er gjenskapt i rom 3, og fokus skal ikke falle til toppen av siden.
  await expect(
    page.getByRole('button', { name: `Flytt ${navn} til et annet rom` }),
  ).toBeFocused();
  await page.reload();
  await expect(
    rom(page, 3).getByRole('listitem').filter({ hasText: navn }),
  ).toBeVisible();
});

test('beholder bekreftet romplassering ved lagringsfeil', async ({ page }) => {
  await åpneRomOgRotasjon(page);
  const navn = await rom(page, 1).getByRole('listitem').first().innerText();
  await page.route('**/treffgjennomforing/romfordeling/**', (route) =>
    route.fulfill({ status: 500, json: { feil: 'Testfeil' } }),
  );
  await flyttMedMeny(page, navn, 2);
  await expect(
    page.getByText(`Vi kunne ikke bekrefte flyttingen av ${navn}.`, {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    rom(page, 1).getByRole('listitem').filter({ hasText: navn }),
  ).toBeVisible();
  await expect(
    rom(page, 2).getByRole('listitem').filter({ hasText: navn }),
  ).toHaveCount(0);
});

test('viser begge romflyttingene når en annen klient har flyttet en annen person', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await expect(page).toHaveURL(/[?&]visSteg=2(?:&|$)/);
  const førsteNavn = await rom(page, 1)
    .getByRole('listitem')
    .first()
    .innerText();
  const andreNavn = await rom(page, 3)
    .getByRole('listitem')
    .first()
    .innerText();
  const annenKlient = await page.context().newPage();

  try {
    await annenKlient.goto(page.url());
    await expect(rom(annenKlient, 1)).toBeVisible();
    await flyttMedMeny(annenKlient, andreNavn, 4);
    await expect(lagringsstatus(annenKlient, 'Romfordeling')).toContainText(
      'Lagret',
    );

    await expect(
      rom(page, 3).getByRole('listitem').filter({ hasText: andreNavn }),
    ).toBeVisible();
    const flyttesvar = page.waitForResponse(
      '**/treffgjennomforing/romfordeling/*',
    );
    await flyttMedMeny(page, førsteNavn, 2);
    const svar = await flyttesvar;
    expect(svar.request().postDataJSON()).toEqual({ romnummer: 2 });
    expect(svar.ok()).toBeTruthy();
    await expect(lagringsstatus(page, 'Romfordeling')).toContainText('Lagret');
    await expect(
      rom(page, 2).getByRole('listitem').filter({ hasText: førsteNavn }),
    ).toBeVisible();
    await expect(
      rom(page, 4).getByRole('listitem').filter({ hasText: andreNavn }),
    ).toBeVisible();
    await expect(
      rom(page, 3).getByRole('listitem').filter({ hasText: andreNavn }),
    ).toHaveCount(0);

    await annenKlient.reload();
    await expect(
      rom(annenKlient, 2).getByRole('listitem').filter({ hasText: førsteNavn }),
    ).toBeVisible();
    await expect(
      rom(annenKlient, 4).getByRole('listitem').filter({ hasText: andreNavn }),
    ).toBeVisible();
  } finally {
    await annenKlient.close();
  }
});

test('ber om bekreftelse før manuelle romplasseringer erstattes', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const opprinnelig = await hentFordeling(page);
  await flyttMedMeny(page, opprinnelig[0][0], 2);
  await expect(lagringsstatus(page, 'Romfordeling')).toContainText('Lagret');
  const manueltFordelt = await hentFordeling(page);
  const dialog = page.getByRole('dialog', { name: 'Fordele alle på nytt?' });

  await page
    .getByRole('button', { name: 'Fordel på nytt', exact: true })
    .click();
  await expect(dialog).toContainText(
    'Har du allerede skrevet rommene på intervjukortene, kan de bli feil.',
  );
  await dialog.getByRole('button', { name: 'Avbryt' }).click();
  await expect(dialog).toBeHidden();
  expect(await hentFordeling(page)).toEqual(manueltFordelt);
  await page
    .getByRole('button', { name: 'Fordel på nytt', exact: true })
    .click();
  const omfordelingssvar = page.waitForResponse(
    '**/treffgjennomforing/romfordeling/fordel',
  );
  await dialog
    .getByRole('button', { name: 'Fordel på nytt', exact: true })
    .click();
  const nyFordeling = TreffgjennomføringSchema.parse(
    await (await omfordelingssvar).json(),
  );
  await expect(dialog).toBeHidden();
  for (const { romnummer, jobbsøkere } of nyFordeling.rom) {
    await expect(rom(page, romnummer).getByRole('listitem')).toHaveCount(
      jobbsøkere.length,
    );
  }
  expect((await hentFordeling(page)).flat().sort()).toEqual(
    opprinnelig.flat().sort(),
  );
});

// Et arbeidsgivernavn over flere linjer skal ikke skyve jobbsøkerlista ned i ett av kortene.
for (const bredde of [800, 1440, 1920])
  test(`romkortene i samme rad har jobbsøkerlistene på samme høyde ved ${bredde} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: bredde, height: 1080 });
    await medLangtArbeidsgivernavn(page);
    await åpneRomOgRotasjon(page);

    const kort = page.locator('main section[aria-labelledby*="-rom-"]');
    await expect(kort.first()).toBeVisible();

    const målinger = await kort.evaluateAll((seksjoner) =>
      seksjoner.map((s) => ({
        rom: s.querySelector('h4')?.textContent,
        topp: Math.round(s.getBoundingClientRect().top),
        listestart: Math.round(
          (s.querySelector('ul') ?? s.lastElementChild!).getBoundingClientRect()
            .top,
        ),
      })),
    );
    const rader = Map.groupBy(målinger, (m) => m.topp);
    const skjeve = [...rader.values()]
      .filter((rad) => {
        const starter = rad.map((m) => m.listestart);
        return Math.max(...starter) - Math.min(...starter) > 1;
      })
      .map((rad) =>
        rad.map((m) => `${m.rom}: ${m.listestart - m.topp}`).join(', '),
      );
    expect(skjeve).toEqual([]);

    // Innholdet skal holde seg inne i sitt eget kort, ellers dekker det nabokortet.
    const overløp = await kort.evaluateAll((seksjoner) =>
      seksjoner.flatMap((s) => {
        const kant = s.getBoundingClientRect();
        return [...s.querySelectorAll('li, p, h4')]
          .filter((el) => el.getBoundingClientRect().right > kant.right + 1)
          .map((el) => `${s.querySelector('h4')?.textContent}: ${el.tagName}`);
      }),
    );
    expect(overløp).toEqual([]);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

test('oppmøtesiden viser rommet etter flytting i rom og rotasjon', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const navn = await rom(page, 1).getByRole('listitem').first().innerText();
  await flyttMedMeny(page, navn, 2);
  await expect(lagringsstatus(page, 'Romfordeling')).toContainText('Lagret');

  await page.getByRole('button', { name: 'Oppmøte', exact: true }).click();
  // Navnet i romkortet har deltakernummer foran, slik som i oppmøtelisten.
  await expect(
    page
      .getByRole('region', { name: 'Oppmøte', exact: true })
      .getByRole('listitem')
      .filter({ hasText: navn }),
  ).toContainText('Rom 2');
});
