import {
  expect,
  lagringsstatus,
  test,
  åpneRomOgRotasjon,
  åpneTreffgjennomføring,
} from './oppsett';
import { TreffgjennomføringSchema } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import {
  romendringVedSlettingTekst,
  ukjentRomendringVedSlettingTekst,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/arbeidsgiver/useRomendringVedSletting';
import { gotoApp } from '@/tests/gotoApp';
import type { Page, Request, Route } from '@playwright/test';

const rom = (page: Page, nummer: number) =>
  page
    .getByRole('region', { name: 'Romfordeling' })
    .getByRole('region', { name: `Rom ${nummer}`, exact: true });

const ventPåGjennomføring = (page: Page) =>
  page.waitForResponse(
    (respons) =>
      respons.request().method() === 'GET' &&
      respons.url().endsWith('/treffgjennomforing-og-oppfolging'),
  );

// Fanen Arbeidsgivere kan hente gjennomføringen når den monteres. Etter
// sletting skal testen bare lese svaret på en henting som startet etter DELETE.
const ventPåGjennomføringEtterSletting = (page: Page) => {
  const etterSletting = new Set<Request>();
  let slettSendt = false;
  page.on('request', (request) => {
    if (request.method() === 'DELETE') slettSendt = true;
    else if (slettSendt) etterSletting.add(request);
  });
  return page.waitForResponse(
    (respons) =>
      etterSletting.has(respons.request()) &&
      respons.request().method() === 'GET' &&
      respons.url().endsWith('/treffgjennomforing-og-oppfolging'),
  );
};

const tellOppfriskninger = (page: Page) => {
  const kall: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'GET' &&
      /\/(arbeidsgiver|arbeidsgiver-med-behov|treffgjennomforing-og-oppfolging)$/.test(
        request.url(),
      )
    ) {
      kall.push(request.url());
    }
  });
  return kall;
};

const fyllNyArbeidsgiver = async (page: Page) => {
  await page.getByRole('button', { name: 'Legg til arbeidsgiver' }).click();
  const dialog = page.getByRole('dialog', { name: /Legg til arbeidsgivere/ });
  await dialog.getByLabel('Finn arbeidsgiver').fill('test');
  await dialog.getByRole('option', { name: /TEST PLUTSELIG KATT/ }).click();
  await dialog.getByLabel('Antall stillinger').fill('2');
  await dialog.getByLabel('Hva arbeidsgiver leter etter').fill('ko');
  await dialog
    .getByRole('option', { name: /\(yrkestittel\)|\(kompetanse\)/i })
    .first()
    .click();
  await dialog.getByRole('combobox', { name: 'Språk' }).click();
  await dialog.getByRole('option', { name: 'Norsk', exact: true }).click();
  await page.keyboard.press('Escape');
  await dialog.getByLabel('Ansettelsesform').click();
  await dialog.getByRole('option', { name: 'Fast', exact: true }).click();
  await page.keyboard.press('Escape');
  return dialog;
};

test('ny arbeidsgiver med behov gir tomt rom i en allerede lastet møteplan', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  const førsteRom = await rom(page, 1).getByRole('listitem').allTextContents();
  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  const dialog = await fyllNyArbeidsgiver(page);
  const oppfriskninger = tellOppfriskninger(page);
  const gjennomføring = ventPåGjennomføring(page);
  await dialog.getByRole('button', { name: 'Legg til', exact: true }).click();
  const oppdatert = TreffgjennomføringSchema.parse(
    await (await gjennomføring).json(),
  );
  expect(oppdatert.antallRom).toBe(6);
  expect(oppdatert.rom[5]).toEqual({
    romnummer: 6,
    navn: null,
    jobbsøkere: [],
  });
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'TEST PLUTSELIG KATT' }),
  ).toBeVisible();
  expect(oppfriskninger).toHaveLength(3);
  expect(new Set(oppfriskninger).size).toBe(3);

  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  await expect(rom(page, 6)).toBeVisible();
  await expect(rom(page, 6)).toHaveAccessibleDescription(
    'Starter her: TEST PLUTSELIG KATT',
  );
  await expect(rom(page, 6).getByRole('listitem')).toHaveCount(0);
  await expect(rom(page, 1).getByRole('listitem')).toHaveText(førsteRom);
  await expect(
    page
      .getByRole('region', { name: 'Hvem er i hvilket rom' })
      .getByRole('columnheader', { name: 'Rom 6', exact: true }),
  ).toBeVisible();
});

test('tømming og sletting bevarer oppmøte og fjerner arbeidsgiveren fra romplan og utskrift', async ({
  page,
}) => {
  const opprettet = page.waitForResponse('**/treffgjennomforing/moteoppsett');
  await åpneRomOgRotasjon(page);
  const før = TreffgjennomføringSchema.parse(await (await opprettet).json());
  const slettetArbeidsgiver = 'Prøvetorget Handel AS';
  await expect(rom(page, 2)).toHaveAccessibleDescription(
    `Starter her: ${slettetArbeidsgiver}`,
  );
  const tredjeRom = await rom(page, 3).getByRole('listitem').allTextContents();
  const flytteknapper = rom(page, 2).getByRole('button', {
    name: /^Flytt .* til et annet rom$/,
  });
  const antall = await flytteknapper.count();
  expect(antall).toBeGreaterThan(0);
  for (let indeks = 0; indeks < antall; indeks++) {
    await flytteknapper.first().click();
    await page.getByRole('menuitem', { name: 'Rom 1', exact: true }).click();
    await expect(lagringsstatus(page, 'Romfordeling')).toContainText('Lagret');
    await expect(flytteknapper).toHaveCount(antall - indeks - 1);
  }
  await expect(rom(page, 2)).toContainText('Ingen jobbsøkere');
  await expect(rom(page, 2)).toHaveAccessibleDescription(
    `Starter her: ${slettetArbeidsgiver}`,
  );
  await page
    .getByRole('button', { name: 'Utskrift til arbeidsgivere' })
    .click();
  const utskriftFørSletting = page.getByRole('dialog', {
    name: 'Utskrift til arbeidsgivere',
  });
  await expect(
    utskriftFørSletting.getByRole('heading', {
      name: slettetArbeidsgiver,
      exact: true,
    }),
  ).toBeVisible();
  await expect(utskriftFørSletting).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(utskriftFørSletting).toBeHidden();
  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  await page.getByRole('button', { name: 'Slett', exact: true }).nth(1).click();
  const dialog = page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
  const oppfriskninger = tellOppfriskninger(page);
  const gjennomføring = ventPåGjennomføringEtterSletting(page);
  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  const oppdatert = TreffgjennomføringSchema.parse(
    await (await gjennomføring).json(),
  );
  expect(oppdatert.antallRom).toBe(4);
  expect(oppdatert.oppmøte).toEqual(før.oppmøte);
  expect(oppdatert.rom.flatMap(({ jobbsøkere }) => jobbsøkere).sort()).toEqual(
    før.rom.flatMap(({ jobbsøkere }) => jobbsøkere).sort(),
  );
  expect(oppdatert.rom.map(({ romnummer }) => romnummer)).toEqual([1, 2, 3, 4]);
  expect(
    oppdatert.arbeidsgiverRekkefølge.map(
      ({ førsteRomnummer }) => førsteRomnummer,
    ),
  ).toEqual([1, 2, 3, 4]);
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Slett', exact: true }),
  ).toHaveCount(4);
  expect(oppfriskninger).toHaveLength(3);
  expect(new Set(oppfriskninger).size).toBe(3);

  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  await expect(rom(page, 4)).toBeVisible();
  await expect(rom(page, 5)).toHaveCount(0);
  await expect(rom(page, 2).getByRole('listitem')).toHaveText(tredjeRom);
  await expect(rom(page, 2)).toHaveAccessibleDescription(
    'Starter her: Testfjord Verksted AS',
  );
  const rotasjon = page.getByRole('region', { name: 'Hvem er i hvilket rom' });
  await expect(rotasjon).not.toContainText(slettetArbeidsgiver);
  await expect(
    rotasjon.getByRole('columnheader', { name: 'Rom 4', exact: true }),
  ).toBeVisible();
  await expect(
    rotasjon.getByRole('columnheader', { name: 'Rom 5', exact: true }),
  ).toHaveCount(0);
  for (const variant of ['arbeidsgivere', 'jobbsøkere']) {
    await page.getByRole('button', { name: `Utskrift til ${variant}` }).click();
    const utskrift = page.getByRole('dialog', {
      name: `Utskrift til ${variant}`,
    });
    await expect(utskrift).not.toContainText(slettetArbeidsgiver);
    await expect(utskrift.getByRole('region')).toHaveCount(4);
    await expect(utskrift).not.toContainText('Rom 5');
    await expect(utskrift).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(utskrift).toBeHidden();
  }
});

test('sletting før møteoppsettet advarer om nye romnumre og fordeler jobbsøkerne fra startrommet', async ({
  page,
}) => {
  const lastet = ventPåGjennomføring(page);
  await åpneTreffgjennomføring(page);
  const før = TreffgjennomføringSchema.parse(await (await lastet).json());
  expect(før.gjeldendeSteg).toBe('OPPMØTE');
  expect(før.rom[1].jobbsøkere.length).toBeGreaterThan(0);

  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  await page.getByRole('button', { name: 'Slett', exact: true }).nth(1).click();
  const dialog = page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
  await expect(dialog.getByText(romendringVedSlettingTekst)).toBeVisible();

  const gjennomføring = ventPåGjennomføringEtterSletting(page);
  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  const etter = TreffgjennomføringSchema.parse(
    await (await gjennomføring).json(),
  );
  await expect(dialog).toBeHidden();
  expect(etter.antallRom).toBe(4);
  expect(etter.rom.map(({ romnummer }) => romnummer)).toEqual([1, 2, 3, 4]);
  expect(etter.rom.flatMap(({ jobbsøkere }) => jobbsøkere).sort()).toEqual(
    før.rom.flatMap(({ jobbsøkere }) => jobbsøkere).sort(),
  );
  expect(etter.oppmøte).toEqual(før.oppmøte);

  // Oppmøtesiden viser de nye romnumrene, og ingen står igjen i rom 5.
  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  const oppmøte = page.getByRole('region', { name: 'Oppmøte', exact: true });
  const flyttet = før.rom[1].jobbsøkere[0];
  const nyttRom = etter.rom.find(({ jobbsøkere }) =>
    jobbsøkere.includes(flyttet),
  )!.romnummer;
  // mock-js-002 heter Etternavn02 i jobbsøkerlisten.
  const etternavn = `Etternavn${flyttet.slice(-2)}`;
  await expect(
    oppmøte.getByRole('listitem').filter({ hasText: etternavn }),
  ).toContainText(`Rom ${nyttRom}`);
  await expect(oppmøte.getByText('Rom 5', { exact: true })).toHaveCount(0);
});

const åpneSlettedialogPåArbeidsgiverfanen = async (page: Page) => {
  await gotoApp(page, '/rekrutteringstreff/workop');
  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  await page.getByRole('button', { name: 'Slett', exact: true }).nth(1).click();
  const dialog = page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
  await expect(dialog).toBeVisible();
  return dialog;
};

test('slettedialogen venter på rommene før sletting kan bekreftes', async ({
  page,
}) => {
  let slipp!: () => void;
  const vent = new Promise<void>((resolve) => {
    slipp = resolve;
  });
  await page.route('**/treffgjennomforing-og-oppfolging', async (route) => {
    await vent;
    await route.continue();
  });
  const slettekall: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'DELETE') slettekall.push(request.url());
  });

  const dialog = await åpneSlettedialogPåArbeidsgiverfanen(page);
  const status = dialog.getByRole('status');
  try {
    await expect(status).toHaveText(
      'Sjekker om noen jobbsøkere får nytt romnummer eller romnavn.',
    );
    // Merker elementet for å sjekke at statusregionen står fast når svaret kommer.
    await status.evaluate((element) => {
      element.dataset.testMerke = 'samme';
    });
    // Aksel gir knappen navnet «Venter…» mens den laster.
    await expect(
      dialog.getByRole('button', { name: 'Venter…' }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: 'Slett', exact: true }),
    ).toHaveCount(0);
    await expect(dialog).not.toContainText(romendringVedSlettingTekst);
  } finally {
    slipp();
  }
  await expect(dialog.getByText(romendringVedSlettingTekst)).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Slett', exact: true }),
  ).toBeEnabled();
  await expect(status).toContainText(romendringVedSlettingTekst);
  await expect(status).toHaveAttribute('data-test-merke', 'samme');
  expect(slettekall).toEqual([]);
});

test('slettedialogen sier at romnumrene kan endres når rommene ikke kan hentes', async ({
  page,
}) => {
  await page.route('**/treffgjennomforing-og-oppfolging', (route) =>
    route.fulfill({ status: 500, body: 'TEKNISK_TESTFEIL' }),
  );
  const dialog = await åpneSlettedialogPåArbeidsgiverfanen(page);
  await expect(
    dialog.getByText(ukjentRomendringVedSlettingTekst),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Slett', exact: true }),
  ).toBeEnabled();
  await expect(dialog).not.toContainText('TEKNISK_TESTFEIL');
});

// Svarer på hentinger av treffgjennomføringen med `førÅpning` til dialogen er
// åpnet, og holder igjen hentinger som starter etter det til testen slipper dem.
// Antallet hentinger før dialogen åpnes varierer: det globale SWR-oppsettet har
// `revalidateOnMount` og `dedupingInterval: 0`, så fanen Arbeidsgivere henter
// også når den monteres, med mindre den første hentingen pågår ennå.
const gjennomføringsruter = async (
  page: Page,
  førÅpning: (route: Route) => Promise<void>,
) => {
  let dialogÅpnet = false;
  let pågårFør = 0;
  let sistFør = 0;
  let antallFør = 0;
  let antallEtter = 0;
  let slipp!: () => void;
  const vent = new Promise<void>((resolve) => {
    slipp = resolve;
  });
  await page.route('**/treffgjennomforing-og-oppfolging', async (route) => {
    if (!dialogÅpnet) {
      antallFør += 1;
      pågårFør += 1;
      try {
        await førÅpning(route);
      } finally {
        pågårFør -= 1;
        sistFør = Date.now();
      }
      return;
    }
    antallEtter += 1;
    await vent;
    await route.continue();
  });
  return {
    /** Åpner fanen og venter til rommene fra `førÅpning` ligger i cachen. */
    åpneFanen: async () => {
      await gotoApp(page, '/rekrutteringstreff/workop');
      await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
      await expect(
        page.getByRole('button', { name: 'Slett', exact: true }).nth(1),
      ).toBeVisible();
      // Fanen kan starte en ny henting litt etter at knappene vises. Vent til
      // ingen henting har pågått på et sekund, slik at en henting etter
      // åpningen kommer fra dialogen.
      await expect
        .poll(
          () => antallFør > 0 && pågårFør === 0 && Date.now() - sistFør > 1000,
          { intervals: [250] },
        )
        .toBe(true);
    },
    åpneDialogen: async () => {
      dialogÅpnet = true;
      await page
        .getByRole('button', { name: 'Slett', exact: true })
        .nth(1)
        .click();
      return page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
    },
    antallEtter: () => antallEtter,
    slipp: () => slipp(),
  };
};

test('slettedialogen henter rommene på nytt og advarer etter den nye fordelingen', async ({
  page,
}) => {
  // Før dialogen åpnes, får cachen tomme rom, så ingen ville fått nytt rom.
  const ruter = await gjennomføringsruter(page, async (route) => {
    const svar = await route.fetch();
    const data = await svar.json();
    await route.fulfill({
      response: svar,
      json: {
        ...data,
        oppmøte: [],
        rom: data.rom.map((r: { romnummer: number }) => ({
          ...r,
          jobbsøkere: [],
        })),
      },
    });
  });
  await ruter.åpneFanen();

  const dialog = await ruter.åpneDialogen();
  const status = dialog.getByRole('status');
  try {
    await expect.poll(ruter.antallEtter).toBeGreaterThanOrEqual(1);
    await expect(status).toHaveText(
      'Sjekker om noen jobbsøkere får nytt romnummer eller romnavn.',
    );
    await expect(
      dialog.getByRole('button', { name: 'Venter…' }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: 'Slett', exact: true }),
    ).toHaveCount(0);
  } finally {
    ruter.slipp();
  }
  // Den nye hentingen har jobbsøkere i startrommet, så advarselen vises.
  await expect(status).toContainText(romendringVedSlettingTekst);
  await expect(
    dialog.getByRole('button', { name: 'Slett', exact: true }),
  ).toBeEnabled();
});

test('en ny henting etter feil vises som henting, ikke som feil', async ({
  page,
}) => {
  const ruter = await gjennomføringsruter(page, (route) =>
    route.fulfill({ status: 500, body: 'TEKNISK_TESTFEIL' }),
  );
  await ruter.åpneFanen();

  const dialog = await ruter.åpneDialogen();
  const status = dialog.getByRole('status');
  try {
    await expect.poll(ruter.antallEtter).toBeGreaterThanOrEqual(1);
    await expect(status).toHaveText(
      'Sjekker om noen jobbsøkere får nytt romnummer eller romnavn.',
    );
    await expect(dialog).not.toContainText(ukjentRomendringVedSlettingTekst);
    await expect(
      dialog.getByRole('button', { name: 'Venter…' }),
    ).toBeDisabled();
  } finally {
    ruter.slipp();
  }
  await expect(status).toContainText(romendringVedSlettingTekst);
  await expect(dialog).not.toContainText(ukjentRomendringVedSlettingTekst);
});

test('arbeidsgiverpanelet oppdaterer tillegg og sletting uten å hente ubrukt gjennomføring', async ({
  page,
}) => {
  const gjennomføringskall: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/treffgjennomforing-og-oppfolging')) {
      gjennomføringskall.push(request.url());
    }
  });
  await gotoApp(page, '/rekrutteringstreff/utkast/rediger');
  const dialog = await fyllNyArbeidsgiver(page);
  await dialog.getByRole('button', { name: 'Legg til', exact: true }).click();
  await expect(dialog).toBeHidden();
  const fjern = page.getByRole('button', { name: 'Fjern TEST PLUTSELIG KATT' });
  await expect(fjern).toBeVisible();
  await fjern.click();
  const slettedialog = page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
  await slettedialog
    .getByRole('button', { name: 'Slett', exact: true })
    .click();
  await expect(slettedialog).toBeHidden();
  await expect(fjern).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Testbedrift AS', exact: true }),
  ).toBeVisible();
  expect(gjennomføringskall).toEqual([]);
});

test('mislykket tillegg beholder dialogen og den lastede møteplanen', async ({
  page,
}) => {
  const uhåndterteFeil: string[] = [];
  page.on('pageerror', (error) => uhåndterteFeil.push(error.message));
  await åpneRomOgRotasjon(page);
  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  const dialog = await fyllNyArbeidsgiver(page);
  await page.route('**/arbeidsgiver-med-behov', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, body: 'TEKNISK_TESTFEIL' })
      : route.continue(),
  );
  await dialog.getByRole('button', { name: 'Legg til', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Kunne ikke legge til arbeidsgiveren. Prøv igjen senere.',
  );
  await expect(dialog).not.toContainText('TEKNISK_TESTFEIL');
  await dialog.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await page.getByRole('tab', { name: 'Treffgjennomføring' }).click();
  await expect(rom(page, 5)).toBeVisible();
  await expect(rom(page, 6)).toHaveCount(0);
  expect(uhåndterteFeil).toEqual([]);
});

test('MSW blokkerer sletting av arbeidsgiver med deltakere i rommet', async ({
  page,
}) => {
  await åpneRomOgRotasjon(page);
  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  await page
    .getByRole('button', { name: 'Slett', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
  await expect(dialog).toBeVisible();
  // Etter at møteoppsettet er lagret, flyttes ingen automatisk.
  await expect(dialog).not.toContainText(romendringVedSlettingTekst);
  const svar = page.waitForResponse(
    (respons) =>
      respons.request().method() === 'DELETE' &&
      respons.url().includes('/arbeidsgiver/'),
  );
  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  expect((await svar).status()).toBe(409);
  await expect(dialog.getByRole('alert')).toContainText(
    '4 jobbsøkere sitter i Rom 1, der arbeidsgiveren starter. Flytt jobbsøkerne til andre rom under Rom og rotasjon før du sletter arbeidsgiveren.',
  );
  await expect(dialog).not.toContainText('registrer');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Avbryt' }).click();
  await expect(
    page.getByText('Eksempelbakeriet AS', { exact: true }),
  ).toBeVisible();
});

const åpneFørsteSlettedialog = async (page: Page) => {
  await åpneRomOgRotasjon(page);
  await page.getByRole('tab', { name: /Arbeidsgivere/ }).click();
  await page
    .getByRole('button', { name: 'Slett', exact: true })
    .first()
    .click();
  return page.getByRole('dialog', { name: 'Slett arbeidsgiver' });
};

test('slettedialog nevner bare registreringene som stopper slettingen', async ({
  page,
}) => {
  const dialog = await åpneFørsteSlettedialog(page);
  await page.route('**/arbeidsgiver/*', (route) =>
    route.request().method() === 'DELETE'
      ? route.fulfill({
          status: 409,
          json: {
            title: 'ArbeidsgiverKanIkkeSlettesException',
            status: 409,
            hint: 'TEKNISK_TESTFEIL',
            personerIRom: 0,
            interesser: 2,
            intervjufordelinger: 0,
            vurderinger: 1,
          },
        })
      : route.continue(),
  );

  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Arbeidsgiveren har 2 registrerte interesser og 1 registrert vurdering. Fjern registreringene før du sletter arbeidsgiveren.',
  );
  await expect(dialog).not.toContainText('jobbsøker');
  await expect(dialog).not.toContainText('intervjufordeling');
  await expect(dialog).not.toContainText('TEKNISK_TESTFEIL');
});

test('slettedialog bruker den generelle teksten når 409-svaret mangler antall', async ({
  page,
}) => {
  const dialog = await åpneFørsteSlettedialog(page);
  let svar: { status: number; contentType: string; body: string } = {
    status: 409,
    contentType: 'application/json',
    // Svar fra en backend som ennå ikke sender antall.
    body: JSON.stringify({
      title: 'ArbeidsgiverKanIkkeSlettesException',
      status: 409,
      hint: 'TEKNISK_TESTFEIL',
    }),
  };
  await page.route('**/arbeidsgiver/*', (route) =>
    route.request().method() === 'DELETE'
      ? route.fulfill(svar)
      : route.continue(),
  );

  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Flytt deltakerne fra rommet der arbeidsgiveren starter til andre rom',
  );
  await expect(dialog).not.toContainText('TEKNISK_TESTFEIL');

  svar = { status: 500, contentType: 'text/plain', body: 'TEKNISK_TESTFEIL' };
  await dialog.getByRole('button', { name: 'Slett', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Kunne ikke slette arbeidsgiveren. Prøv igjen senere.',
  );
  await expect(dialog).not.toContainText('TEKNISK_TESTFEIL');
});
