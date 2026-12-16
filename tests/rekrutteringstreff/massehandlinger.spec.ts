import type {
  JobbsøkerSøkResponsDTO,
  JobbsøkerSøkTreffDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkerSøk';
import { RekrutteringstreffBaseSchema } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import { AktuellForTreffStatus } from '@/app/rekrutteringstreff/_types/constants';
import { gotoApp } from '@/tests/gotoApp';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

function lagJobbsøker(
  index: number,
  status = 'LAGT_TIL',
): JobbsøkerSøkTreffDTO {
  return {
    personTreffId: `TEST-PERSON-${index}`,
    fødselsnummer: `TEST-FNR-${index}`,
    fornavn: 'Testperson',
    etternavn: `Eksempel${String(index).padStart(3, '0')}`,
    status,
    aktuellForTreffStatus: AktuellForTreffStatus.VURDERES,
    lagtTilDato: null,
    lagtTilAv: null,
    lagtTilAvNavn: null,
    alder: 36,
    innsatsgruppe: null,
    minsideHendelser: [],
    kontornummer: null,
  };
}

async function mockSøk(page: Page, jobbsøkere: JobbsøkerSøkTreffDTO[]) {
  await page.route('**/api/rekrutteringstreff/*/jobbsoker/sok', (route) => {
    const body = route.request().postDataJSON() as {
      side: number;
      antallPerSide: number;
    };
    const synlige = jobbsøkere.filter((j) => j.status !== 'SLETTET');
    const respons: JobbsøkerSøkResponsDTO = {
      jobbsøkere: synlige.slice(
        (body.side - 1) * body.antallPerSide,
        body.side * body.antallPerSide,
      ),
      totalt: synlige.length,
      side: body.side,
      antallSkjulte: 0,
      antallSlettede: jobbsøkere.length - synlige.length,
      antallPerStatus: {},
      antallPerAktuellForTreffStatus: {},
      antallPerAldersgruppe: {},
      antallPerKontor: {},
    };
    return route.fulfill({ json: respons });
  });
}

async function markerAlle(page: Page) {
  await page
    .getByRole('checkbox', { name: 'Marker alle på siden', exact: true })
    .check();
}

for (const handling of ['inviter', 'slett', 'status'] as const) {
  test(`Fjerning fra ${handling}-modalen endrer bare innsendt utvalg`, async ({
    page,
  }) => {
    const jobbsøkere = [
      lagJobbsøker(1),
      lagJobbsøker(2),
      lagJobbsøker(3, 'INVITERT'),
    ];
    await mockSøk(page, jobbsøkere);
    const innsendte: string[] = [];
    let frigi = () => {};
    const venter = new Promise<void>((resolve) => {
      frigi = resolve;
    });
    await page.route('**/jobbsoker/inviter', async (route) => {
      innsendte.push(...route.request().postDataJSON().personTreffIder);
      await venter;
      await route.fulfill({ json: {} });
    });
    await page.route('**/jobbsoker/*/slett', async (route) => {
      innsendte.push(route.request().url().split('/').at(-2)!);
      await venter;
      await route.fulfill({ status: 200, body: '' });
    });
    await page.route(
      '**/jobbsoker/*/aktuell-for-treff-status',
      async (route) => {
        innsendte.push(route.request().url().split('/').at(-2)!);
        await venter;
        await route.fulfill({ json: {} });
      },
    );
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    await page
      .getByRole('button', {
        name:
          handling === 'status'
            ? 'Endre intern status (3)'
            : handling === 'slett'
              ? 'Slett (2)'
              : 'Inviter (2)',
        exact: true,
      })
      .click();
    const dialog = page.getByRole('dialog');
    if (handling !== 'status') {
      await expect(
        dialog.getByRole('button', {
          name:
            handling === 'inviter'
              ? 'Disse jobbsøkerne blir ikke invitert'
              : 'Disse jobbsøkerne blir utelatt',
        }),
      ).toBeVisible();
      await expect(
        dialog.getByText('Er allerede invitert eller har deltatt.'),
      ).toBeVisible();
    }
    if (handling === 'inviter') await dialog.getByRole('checkbox').check();
    await dialog
      .getByRole('button', {
        name: 'Fjern Testperson Eksempel001',
        exact: true,
      })
      .press('Enter');
    await dialog
      .getByRole('button', {
        name: 'Fjern Testperson Eksempel003',
        exact: true,
      })
      .click();
    if (handling === 'inviter') {
      await expect(dialog.getByRole('checkbox')).not.toBeChecked();
      await dialog.getByRole('checkbox').check();
    }
    if (handling === 'status')
      await dialog
        .getByRole('combobox', { name: 'Ny intern status' })
        .selectOption('AKTUELL');
    await dialog
      .getByRole('button', {
        name:
          handling === 'status'
            ? 'Lagre intern status'
            : handling === 'slett'
              ? 'Slett 1 jobbsøker'
              : 'Inviter jobbsøkeren',
        exact: true,
      })
      .click();
    await expect(
      dialog.getByRole('button', {
        name: 'Fjern Testperson Eksempel002',
        exact: true,
      }),
    ).toBeDisabled();
    frigi();
    if (handling === 'slett') {
      await expect(dialog.getByText('Slettet fra treffet.')).toBeVisible();
      await dialog
        .getByRole('button', { name: 'Lukk', exact: true })
        .last()
        .click();
    } else await expect(dialog).not.toBeVisible();
    expect(innsendte).toEqual(['TEST-PERSON-2']);
    await expect(
      page.getByRole('button', { name: '2 markert', exact: true }),
    ).toBeVisible();
  });

  test(`Fjerning av siste kandidat sperrer ${handling} uten å fjerne personen fra treffet`, async ({
    page,
  }) => {
    await mockSøk(page, [lagJobbsøker(1)]);
    const innsendte: string[] = [];
    page.on('request', (request) => {
      if (
        /\/jobbsoker\/(inviter|[^/]+\/(slett|aktuell-for-treff-status))$/.test(
          request.url(),
        )
      )
        innsendte.push(request.url());
    });
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    await page
      .getByRole('button', {
        name:
          handling === 'status'
            ? 'Endre intern status (1)'
            : handling === 'slett'
              ? 'Slett (1)'
              : 'Inviter (1)',
        exact: true,
      })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('button', {
        name: 'Fjern Testperson Eksempel001',
        exact: true,
      })
      .click();
    const sendKnapp = dialog.getByRole('button', {
      name:
        handling === 'status'
          ? 'Lagre intern status'
          : handling === 'slett'
            ? 'Slett 0 jobbsøkere'
            : 'Inviter 0 jobbsøkere',
      exact: true,
    });
    if (handling === 'inviter') {
      await expect(sendKnapp).toHaveAttribute('aria-disabled', 'true');
    } else await expect(sendKnapp).toBeDisabled();
    expect(innsendte).toEqual([]);
    await dialog.getByRole('button', { name: 'Avbryt', exact: true }).click();
    await expect(
      page.getByRole('button', { name: '1 markert', exact: true }),
    ).toBeVisible();
  });
}

for (const handling of ['inviter', 'slett', 'status'] as const) {
  test(`Lange inkluderte og utelatte utvalg i ${handling} kan åpnes med tastatur`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({
      width: handling === 'inviter' ? 1440 : 680,
      height: 900,
    });
    const jobbsøkere = Array.from({ length: 12 }, (_, i) =>
      lagJobbsøker(
        i + 1,
        handling !== 'status' && i >= 6 ? 'INVITERT' : 'LAGT_TIL',
      ),
    );
    jobbsøkere[0].etternavn =
      'Eksempelmedetlangtsammenhengendetestnavnsomskalbrytes';
    await mockSøk(page, jobbsøkere);
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    if (handling === 'status')
      jobbsøkere.slice(6).forEach((j) => {
        j.status = 'SLETTET';
      });
    await page
      .getByRole('button', {
        name:
          handling === 'status'
            ? 'Endre intern status (12)'
            : handling === 'slett'
              ? 'Slett (6)'
              : 'Inviter (6)',
        exact: true,
      })
      .click();
    const dialog = page.getByRole('dialog');
    const inkludert = dialog.getByRole('button', {
      name:
        handling === 'inviter'
          ? 'Disse jobbsøkerne blir invitert'
          : handling === 'slett'
            ? 'Disse jobbsøkerne blir slettet'
            : 'Disse jobbsøkerne får endret intern status',
      exact: true,
    });
    const utelatt = dialog.getByRole('button', {
      name:
        handling === 'inviter'
          ? 'Disse jobbsøkerne blir ikke invitert'
          : 'Disse jobbsøkerne blir utelatt',
      exact: true,
    });
    await expect(inkludert).toHaveAttribute('aria-expanded', 'false');
    await expect(utelatt).toHaveAttribute('aria-expanded', 'false');
    await page.screenshot({
      path: testInfo.outputPath('modalutvalg-lukket.png'),
    });
    await inkludert.press('Enter');
    await utelatt.press('Enter');
    await expect(
      dialog.getByRole('button', { name: /^Fjern Testperson/ }),
    ).toHaveCount(12);
    const tilgjengelighet = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(tilgjengelighet.violations).toEqual([]);
    const ingenHorisontalScroll = await dialog.evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth + 1 &&
        Array.from(element.querySelectorAll('li')).every(
          (barn) => barn.scrollWidth <= barn.clientWidth + 1,
        ),
    );
    expect(ingenHorisontalScroll).toBe(true);
    await inkludert.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('modalutvalg.png') });
    await utelatt.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath('modalutvalg-utelatt.png'),
    });
    await dialog
      .getByRole('button', {
        name: 'Fjern Testperson Eksempel012',
        exact: true,
      })
      .press('Enter');
    await expect(
      dialog.getByRole('button', { name: /^Fjern Testperson/ }),
    ).toHaveCount(11);
  });
}

for (const kategori of ['REKRUTTERINGSTREFF', 'WORKOP'] as const) {
  test(`Intern status gjelder også inviterte og svarte i ${kategori}`, async ({
    page,
  }) => {
    await page.route('**/api/rekrutteringstreff/publisert', async (route) => {
      const respons = await route.fetch();
      const treff = RekrutteringstreffBaseSchema.parse(await respons.json());
      await route.fulfill({ json: { ...treff, kategori } });
    });
    const jobbsøkere = [
      lagJobbsøker(1),
      lagJobbsøker(2, 'INVITERT'),
      lagJobbsøker(3, 'SVART_JA'),
    ];
    await mockSøk(page, jobbsøkere);
    const endrede: string[] = [];
    await page.route(
      '**/jobbsoker/*/aktuell-for-treff-status',
      async (route) => {
        const id = route.request().url().split('/').at(-2);
        const jobbsøker = jobbsøkere.find((j) => j.personTreffId === id);
        expect(jobbsøker).toBeDefined();
        if (!jobbsøker) throw new Error('Uventet kandidat');
        expect(route.request().postDataJSON()).toEqual({
          aktuellForTreffStatus: 'AKTUELL',
        });
        jobbsøker.aktuellForTreffStatus = AktuellForTreffStatus.AKTUELL;
        endrede.push(jobbsøker.personTreffId);
        await route.fulfill({ json: {} });
      },
    );
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    await expect(
      page.getByRole('button', { name: 'Inviter (1)', exact: true }),
    ).toBeEnabled();
    await expect(
      page.getByRole('button', { name: 'Slett (1)', exact: true }),
    ).toBeEnabled();
    await page.getByRole('button', { name: 'Endre intern status (3)' }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Endre intern status',
      exact: true,
    });
    const tilgjengelighet = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(tilgjengelighet.violations).toEqual([]);
    await dialog
      .getByRole('combobox', { name: 'Ny intern status' })
      .selectOption('AKTUELL');
    await dialog.getByRole('button', { name: 'Lagre intern status' }).click();
    await expect(dialog).not.toBeVisible();
    expect(endrede).toEqual(jobbsøkere.map((j) => j.personTreffId));
    await expect(
      page.getByRole('button', { name: /^\d+ markert$/ }),
    ).toHaveCount(0);
  });
}

for (const alleHarStatus of [false, true]) {
  test(`Status hopper over ferskt bekreftet målstatus (${alleHarStatus ? 'alle' : 'blandet'}) og lukker`, async ({
    page,
  }) => {
    const jobbsøkere = [lagJobbsøker(1), lagJobbsøker(2)];
    await mockSøk(page, jobbsøkere);
    const endrede: string[] = [];
    await page.route(
      '**/jobbsoker/*/aktuell-for-treff-status',
      async (route) => {
        const id = route.request().url().split('/').at(-2);
        const jobbsøker = jobbsøkere.find((j) => j.personTreffId === id);
        if (!jobbsøker) throw new Error('Uventet kandidat');
        jobbsøker.aktuellForTreffStatus = AktuellForTreffStatus.AKTUELL;
        endrede.push(jobbsøker.personTreffId);
        await route.fulfill({ json: {} });
      },
    );
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    await page.getByRole('button', { name: 'Endre intern status (2)' }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Endre intern status',
      exact: true,
    });
    jobbsøkere[0].aktuellForTreffStatus = AktuellForTreffStatus.AKTUELL;
    if (alleHarStatus)
      jobbsøkere[1].aktuellForTreffStatus = AktuellForTreffStatus.AKTUELL;
    await dialog
      .getByRole('combobox', { name: 'Ny intern status' })
      .selectOption('AKTUELL');
    await dialog.getByRole('button', { name: 'Lagre intern status' }).click();
    await expect(dialog).not.toBeVisible();
    expect(endrede).toEqual(alleHarStatus ? [] : ['TEST-PERSON-2']);
    await expect(
      page.getByRole('button', { name: /^\d+ markert$/ }),
    ).toHaveCount(0);
  });
}

test('Delvis statusfeil beholder dialogen og nytt forsøk behandler bare gjenstående', async ({
  page,
}) => {
  const jobbsøkere = [lagJobbsøker(1), lagJobbsøker(2), lagJobbsøker(3)];
  await mockSøk(page, jobbsøkere);
  const endrede: string[] = [];
  let avvis = true;
  await page.route('**/jobbsoker/*/aktuell-for-treff-status', async (route) => {
    const id = route.request().url().split('/').at(-2);
    const jobbsøker = jobbsøkere.find((j) => j.personTreffId === id);
    if (!jobbsøker) throw new Error('Uventet kandidat');
    endrede.push(jobbsøker.personTreffId);
    if (avvis && id !== 'TEST-PERSON-1') {
      await route.fulfill({ status: 503, json: { feil: 'Ukjent resultat' } });
    } else {
      jobbsøker.aktuellForTreffStatus = AktuellForTreffStatus.AKTUELL;
      await route.fulfill({ json: {} });
    }
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Endre intern status (3)' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Endre intern status',
    exact: true,
  });
  await dialog
    .getByRole('combobox', { name: 'Ny intern status' })
    .selectOption('AKTUELL');
  await dialog.getByRole('button', { name: 'Lagre intern status' }).click();
  await expect(dialog.getByText('1 av 3 er fullført.')).toBeVisible();
  await expect(
    dialog.getByText(
      'Kunne ikke bekrefte resultatet. Kontroller status før du prøver igjen.',
    ),
  ).toHaveCount(2);
  await expect(
    page.getByRole('button', {
      name: '2 markert',
      exact: true,
      includeHidden: true,
    }),
  ).toHaveCount(1);
  await expect(
    dialog.getByRole('button', {
      name: 'Fjern Testperson Eksempel001',
      exact: true,
    }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: 'Fjern Testperson Eksempel003', exact: true })
    .click();
  avvis = false;
  await dialog
    .getByRole('button', { name: 'Prøv igjen for gjenstående' })
    .click();
  await expect(dialog).not.toBeVisible();
  expect(endrede).toEqual([
    'TEST-PERSON-1',
    'TEST-PERSON-2',
    'TEST-PERSON-3',
    'TEST-PERSON-2',
  ]);
  await expect(
    page.getByRole('button', { name: '1 markert', exact: true }),
  ).toBeVisible();
});

test('Slett beholder feil og utelatte, og et nytt forsøk gjentar ikke vellykkede', async ({
  page,
}) => {
  const jobbsøkere = [
    lagJobbsøker(1),
    lagJobbsøker(2),
    lagJobbsøker(3, 'INVITERT'),
  ];
  await mockSøk(page, jobbsøkere);
  const slettede: string[] = [];
  let avvisAndre = true;
  await page.route('**/jobbsoker/*/slett', async (route) => {
    const id = route.request().url().split('/').at(-2);
    if (id === 'TEST-PERSON-2' && avvisAndre) {
      await route.fulfill({
        status: 422,
        json: { feil: 'Har registreringer' },
      });
      return;
    }
    const jobbsøker = jobbsøkere.find((j) => j.personTreffId === id);
    if (!jobbsøker) throw new Error('Uventet kandidat');
    jobbsøker.status = 'SLETTET';
    slettede.push(jobbsøker.personTreffId);
    await route.fulfill({ status: 200, body: '' });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Slett (2)', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Slett markerte jobbsøkere',
  });
  await expect(
    dialog.getByText('Er allerede invitert eller har deltatt.'),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Slett 2 jobbsøkere', exact: true })
    .click();
  await expect(
    dialog.getByText('Slettet fra treffet.', { exact: true }),
  ).toHaveCount(1);
  await expect(
    dialog.getByText(/Kunne ikke slette: statusen er endret/),
  ).toBeVisible();
  avvisAndre = false;
  await dialog
    .getByRole('button', { name: 'Prøv igjen for gjenstående' })
    .click();
  await expect(
    dialog.getByText('Slettet fra treffet.', { exact: true }),
  ).toHaveCount(2);
  expect(slettede).toEqual(['TEST-PERSON-1', 'TEST-PERSON-2']);
  await dialog
    .getByRole('button', { name: 'Lukk', exact: true })
    .last()
    .click();
  await expect(
    page.getByRole('button', { name: '1 markert', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('checkbox', { name: /Velg kandidat/ }),
  ).toHaveCount(1);
});

test('Utkast-eiere får markere og endre intern status, men ikke sende invitasjon eller legge til', async ({
  page,
}) => {
  const jobbsøkere = [lagJobbsøker(1)];
  await mockSøk(page, jobbsøkere);
  const skrivekall: string[] = [];
  await page.route(
    '**/api/rekrutteringstreff/utkast/jobbsoker/*/aktuell-for-treff-status',
    async (route) => {
      expect(route.request().method()).toBe('PUT');
      expect(route.request().postDataJSON()).toEqual({
        aktuellForTreffStatus: 'AKTUELL',
      });
      jobbsøkere[0].aktuellForTreffStatus = AktuellForTreffStatus.AKTUELL;
      skrivekall.push(route.request().method());
      await route.fulfill({ json: {} });
    },
  );
  await page.route(
    '**/api/rekrutteringstreff/utkast/jobbsoker/*/slett',
    async (route) => {
      expect(route.request().method()).toBe('DELETE');
      jobbsøkere[0].status = 'SLETTET';
      skrivekall.push(route.request().method());
      await route.fulfill({ status: 200, body: '' });
    },
  );
  await gotoApp(page, '/rekrutteringstreff/utkast');
  await expect(
    page.getByRole('heading', { name: 'Treffet er ikke publisert enda' }),
  ).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();
  await markerAlle(page);
  await expect(
    page.getByRole('button', { name: 'Inviter (1)', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Endre intern status (1)' }),
  ).toBeEnabled();
  await expect(
    page.getByRole('button', { name: 'Slett (1)', exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole('button', { name: /Legg til jobbsøker/ }),
  ).toBeDisabled();
  await expect(
    page.getByText('Publiser treffet før du sender invitasjoner.'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Endre intern status (1)', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Ny intern status' })
    .selectOption('AKTUELL');
  await dialog.getByRole('button', { name: 'Lagre intern status' }).click();
  await expect(dialog).not.toBeVisible();
  await markerAlle(page);
  await page.getByRole('button', { name: 'Slett (1)', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'Slett 1 jobbsøker', exact: true })
    .click();
  await expect(
    dialog.getByText('Slettet fra treffet.', { exact: true }),
  ).toBeVisible();
  expect(skrivekall).toEqual(['PUT', 'DELETE']);
});

for (const handling of ['Inviter', 'Endre intern status', 'Slett']) {
  test(`${handling} sender ingen skrivekall når treffet avlyses ved fersk kontroll`, async ({
    page,
  }) => {
    await mockSøk(page, [lagJobbsøker(1)]);
    let avlyst = false;
    await page.route('**/api/rekrutteringstreff/publisert', async (route) => {
      const respons = await route.fetch();
      const treff = RekrutteringstreffBaseSchema.parse(await respons.json());
      await route.fulfill({
        json: { ...treff, status: avlyst ? 'AVLYST' : treff.status },
      });
    });
    const skrivekall: string[] = [];
    page.on('request', (request) => {
      if (
        /\/jobbsoker\/(inviter|[^/]+\/(slett|aktuell-for-treff-status))$/.test(
          request.url(),
        )
      )
        skrivekall.push(request.url());
    });
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    await page
      .getByRole('button', { name: `${handling} (1)`, exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    if (handling === 'Inviter') await dialog.getByRole('checkbox').check();
    if (handling === 'Endre intern status')
      await dialog
        .getByRole('combobox', { name: 'Ny intern status' })
        .selectOption('AKTUELL');
    avlyst = true;
    await dialog
      .getByRole('button', {
        name:
          handling === 'Inviter'
            ? 'Inviter jobbsøkeren'
            : handling === 'Slett'
              ? 'Slett 1 jobbsøker'
              : 'Lagre intern status',
        exact: true,
      })
      .click();
    await expect(
      dialog.getByText(
        handling === 'Inviter'
          ? 'Treffets status eller tilgangen er endret. Ingen invitasjoner ble sendt.'
          : 'Treffets status eller tilgangen er endret. Ingen nye handlinger ble sendt.',
        { exact: true },
      ),
    ).toBeVisible();
    expect(skrivekall).toEqual([]);
  });
}

test('Usikkert sletteresultat og senere søkefravær beholdes uavklart og markert', async ({
  page,
}) => {
  const jobbsøkere = [lagJobbsøker(1)];
  await mockSøk(page, jobbsøkere);
  let antallSlettekall = 0;
  await page.route('**/jobbsoker/*/slett', async (route) => {
    antallSlettekall++;
    jobbsøkere[0].status = 'SLETTET';
    await route.fulfill({ status: 503, json: { feil: 'Ukjent resultat' } });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Slett (1)', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: 'Slett 1 jobbsøker', exact: true })
    .click();
  await expect(
    dialog.getByText(
      'Kunne ikke bekrefte resultatet. Kontroller status før du prøver igjen.',
      { exact: true },
    ),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Prøv igjen for gjenstående' })
    .click();
  await expect(
    dialog.getByText('Er ikke lenger tilgjengelig på treffet.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Slettet fra treffet.', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', {
      name: '1 markert',
      exact: true,
      includeHidden: true,
    }),
  ).toHaveCount(1);
  expect(antallSlettekall).toBe(1);
});

for (const bredde of [1440, 900, 680]) {
  test(`Legg til ligger ved filtrene over massehandlingene ved ${bredde}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: bredde, height: 1080 });
    await mockSøk(page, [lagJobbsøker(1), lagJobbsøker(2)]);
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    const leggTil = page.getByRole('button', {
      name: 'Legg til jobbsøker',
      exact: true,
    });
    await expect(leggTil).toHaveCount(1);
    await expect(leggTil).toBeEnabled();
    const leggTilBoks = await leggTil.boundingBox();
    const markerBoks = await page
      .getByRole('button', {
        name: 'Inviter (2)',
        exact: true,
      })
      .boundingBox();
    const søkBoks = await page
      .getByRole('searchbox', { name: 'Jobbsøkersøk' })
      .boundingBox();
    if (!leggTilBoks || !markerBoks || !søkBoks)
      throw new Error('Mangler synlige kontroller');
    expect(leggTilBoks.y + leggTilBoks.height).toBeLessThanOrEqual(
      markerBoks.y,
    );
    expect(leggTilBoks.x + leggTilBoks.width).toBeLessThanOrEqual(bredde);
    if (bredde === 1440) {
      expect(Math.abs(leggTilBoks.y - søkBoks.y)).toBeLessThan(2);
      expect(leggTilBoks.x).toBeGreaterThan(søkBoks.x + søkBoks.width);
    }
    await expect(
      page.getByRole('button', { name: 'Inviter (2)', exact: true }),
    ).toBeVisible();
    await leggTil.click();
    await expect(
      page.getByRole('menuitem', { name: 'Finn jobbsøker', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Legg til via fødselsnummer' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await page.screenshot({ path: testInfo.outputPath('layout.png') });
  });
}

test('Utkastlisten har ett rulleområde uten nestet scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await mockSøk(
    page,
    Array.from({ length: 25 }, (_, index) => lagJobbsøker(index + 1)),
  );
  await gotoApp(page, '/rekrutteringstreff/utkast?visFane=jobbsøkere');
  const sisteJobbsøker = page.getByRole('checkbox', {
    name: 'Velg kandidat Eksempel025, Testperson',
    exact: true,
  });
  const rulleområde = page.locator('.scroll-container').filter({
    has: sisteJobbsøker,
  });
  await expect(rulleområde).toHaveCount(1);
  await expect
    .poll(() => rulleområde.evaluate((el) => el.scrollHeight > el.clientHeight))
    .toBe(true);
  await rulleområde.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(sisteJobbsøker).toBeInViewport();
  await expect(
    page.getByRole('checkbox', { name: 'Marker alle på siden', exact: true }),
  ).toBeInViewport();
});

test('Kontrollfeil før invitasjon viser at ingen er sendt og kan forsøkes på nytt', async ({
  page,
}) => {
  await mockSøk(page, [lagJobbsøker(1)]);
  let antallInvitasjonskall = 0;
  await page.route('**/jobbsoker/inviter', async (route) => {
    antallInvitasjonskall++;
    await route.fulfill({ json: {} });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Inviter (1)', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox').check();

  let avvisKontroll = true;
  await page.route('**/api/rekrutteringstreff/*/jobbsoker/sok', (route) =>
    avvisKontroll
      ? route.fulfill({ status: 503, json: { feil: 'Kontroll utilgjengelig' } })
      : route.fallback(),
  );
  const inviter = dialog.getByRole('button', {
    name: 'Inviter jobbsøkeren',
    exact: true,
  });
  await inviter.click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Kunne ikke kontrollere utvalget. Ingen invitasjoner ble sendt. Prøv igjen.',
  );
  expect(antallInvitasjonskall).toBe(0);
  await expect(
    dialog.getByRole('button', { name: 'Kontroller status på nytt' }),
  ).toHaveCount(0);

  avvisKontroll = false;
  await inviter.click();
  await expect(dialog).not.toBeVisible();
  expect(antallInvitasjonskall).toBe(1);
});

test('Inviter kontrollerer markerte på tidligere sider og etter de første 100', async ({
  page,
}) => {
  const jobbsøkere = Array.from({ length: 101 }, (_, index) =>
    lagJobbsøker(index + 1),
  );
  await mockSøk(page, jobbsøkere);
  const innsendte: string[][] = [];
  await page.route('**/jobbsoker/inviter', async (route) => {
    const body = route.request().postDataJSON() as {
      personTreffIder: string[];
    };
    innsendte.push(body.personTreffIder);
    for (const j of jobbsøkere)
      if (body.personTreffIder.includes(j.personTreffId)) j.status = 'INVITERT';
    await route.fulfill({ json: {} });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await page
    .getByRole('checkbox', {
      name: 'Velg kandidat Eksempel001, Testperson',
      exact: true,
    })
    .check();
  await page
    .getByRole('combobox', { name: 'Antall per side' })
    .selectOption('100');
  await page.getByRole('button', { name: 'Neste side' }).click();
  await page
    .getByRole('checkbox', {
      name: 'Velg kandidat Eksempel101, Testperson',
      exact: true,
    })
    .check();
  jobbsøkere[0].status = 'INVITERT';
  await page.getByRole('button', { name: 'Inviter (2)', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Inviter jobbsøkeren til treff',
  });
  await expect(
    dialog.getByText('Testperson Eksempel101', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Er allerede invitert eller har deltatt.'),
  ).toBeVisible();
  await dialog.getByRole('checkbox').check();
  await dialog
    .getByRole('button', { name: 'Inviter jobbsøkeren', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  expect(innsendte).toEqual([['TEST-PERSON-101']]);
  await expect(
    page.getByRole('button', { name: '1 markert', exact: true }),
  ).toBeVisible();
});

for (const avvik of ['endret total', 'annen side'] as const) {
  test(`Utvalgskontroll avviser ${avvik} uten å utelate valgte personer`, async ({
    page,
  }) => {
    const jobbsøkere = Array.from({ length: 101 }, (_, i) =>
      lagJobbsøker(i + 1),
    );
    await mockSøk(page, jobbsøkere);
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await page
      .getByRole('combobox', { name: 'Antall per side' })
      .selectOption('100');
    await page.getByRole('button', { name: 'Neste side' }).click();
    await markerAlle(page);
    let avvis = true;
    await page.route(
      '**/api/rekrutteringstreff/*/jobbsoker/sok',
      async (route) => {
        const body = route.request().postDataJSON();
        if (avvis && body.antallPerSide === 100 && body.side === 2) {
          await route.fulfill({
            json: {
              jobbsøkere: [],
              totalt: avvik === 'endret total' ? 100 : 101,
              side: avvik === 'annen side' ? 1 : 2,
              antallSkjulte: 0,
              antallSlettede: 0,
              antallPerStatus: {},
              antallPerAktuellForTreffStatus: {},
              antallPerAldersgruppe: {},
              antallPerKontor: {},
            },
          });
        } else await route.fallback();
      },
    );
    const åpne = page.getByRole('button', {
      name: 'Endre intern status (1)',
      exact: true,
    });
    await åpne.click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Kunne ikke kontrollere de markerte jobbsøkerne. Prøv igjen.',
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '1 markert', exact: true }),
    ).toBeVisible();
    avvis = false;
    await åpne.click();
    await expect(
      page
        .getByRole('dialog')
        .getByText('Testperson Eksempel101', { exact: true }),
    ).toBeVisible();
  });
}

for (const tilfelle of [
  { handling: 'Inviter', endring: 'avmarkering' },
  { handling: 'Slett', endring: 'filter' },
  { handling: 'Endre intern status', endring: 'ABA' },
] as const) {
  test(`${tilfelle.handling}: ${tilfelle.endring} ugyldiggjør gammel forberedelse uten å frigjøre den nye`, async ({
    page,
  }) => {
    await mockSøk(page, [lagJobbsøker(1), lagJobbsøker(2)]);
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    const første = page.getByRole('checkbox', {
      name: 'Velg kandidat Eksempel001, Testperson',
      exact: true,
    });
    const andre = page.getByRole('checkbox', {
      name: 'Velg kandidat Eksempel002, Testperson',
      exact: true,
    });
    await første.check();
    const frigi: (() => void)[] = [];
    await page.route(
      '**/api/rekrutteringstreff/*/jobbsoker/sok',
      async (route) => {
        if (route.request().postDataJSON().antallPerSide === 100) {
          await new Promise<void>((resolve) => frigi.push(resolve));
        }
        await route.fallback();
      },
    );
    const åpne = page.getByRole('button', {
      name: `${tilfelle.handling} (1)`,
      exact: true,
    });
    await åpne.click();
    await expect.poll(() => frigi.length).toBe(1);
    if (tilfelle.endring === 'filter') {
      await page.getByRole('searchbox').fill('Testperson');
      await expect(
        page.getByRole('button', { name: '1 markert', exact: true }),
      ).toHaveCount(0);
    } else await første.uncheck();
    if (tilfelle.endring === 'ABA') await første.check();
    else await andre.check();
    await expect(åpne).toBeEnabled();
    await åpne.click();
    await expect.poll(() => frigi.length).toBe(2);
    const gammelRespons = page.waitForResponse(
      (response) =>
        response.url().endsWith('/jobbsoker/sok') &&
        response.request().postDataJSON().antallPerSide === 100,
    );
    frigi[0]();
    await (await gammelRespons).finished();
    // La responsen og Reacts oppdateringer behandles før den nyere kontrollen frigis.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByRole('button', {
        name: tilfelle.handling === 'Slett' ? 'Inviter (1)' : 'Slett (1)',
        exact: true,
      }),
    ).toBeDisabled();
    frigi[1]();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const forventet =
      tilfelle.endring === 'ABA'
        ? 'Testperson Eksempel001'
        : 'Testperson Eksempel002';
    await expect(dialog.getByText(forventet, { exact: true })).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: /^Fjern Testperson/ }),
    ).toHaveCount(1);
  });
}

for (const endring of ['filter', 'unmount'] as const) {
  test(`${endring} under treffkontrollen åpner ikke en gammel dialog`, async ({
    page,
  }) => {
    await mockSøk(page, [lagJobbsøker(1)]);
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    let frigi = () => {};
    const venter = new Promise<void>((resolve) => {
      frigi = resolve;
    });
    let kontrollerer = false;
    await page.route('**/api/rekrutteringstreff/publisert', async (route) => {
      kontrollerer = true;
      await venter;
      await route.fallback();
    });
    const skrivekall: string[] = [];
    page.on('request', (request) => {
      if (
        /\/jobbsoker\/(inviter|[^/]+\/(slett|aktuell-for-treff-status))$/.test(
          request.url(),
        )
      )
        skrivekall.push(request.url());
    });
    await page
      .getByRole('button', { name: 'Endre intern status (1)', exact: true })
      .click();
    await expect.poll(() => kontrollerer).toBe(true);
    if (endring === 'filter') {
      await page.getByRole('searchbox').fill('Testperson');
      await expect(
        page.getByRole('button', { name: '1 markert', exact: true }),
      ).toHaveCount(0);
    } else {
      await page.getByRole('tab', { name: 'Om treffet', exact: true }).click();
      await page.getByRole('tab', { name: /^Jobbsøkere/ }).click();
      await expect(page.getByRole('searchbox')).toBeVisible();
    }
    const respons = page.waitForResponse((response) =>
      response.url().endsWith('/api/rekrutteringstreff/publisert'),
    );
    frigi();
    await (await respons).finished();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByRole('button', {
        name: 'Endre intern status (0)',
        exact: true,
      }),
    ).toBeDisabled();
    expect(skrivekall).toEqual([]);
  });
}

test('Polling, sidebytte og sortering med samme valgte ID avbryter ikke forberedelsen', async ({
  page,
}) => {
  const jobbsøkere = Array.from({ length: 26 }, (_, i) => lagJobbsøker(i + 1));
  await mockSøk(page, jobbsøkere);
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await page
    .getByRole('checkbox', {
      name: 'Velg kandidat Eksempel001, Testperson',
      exact: true,
    })
    .check();
  let frigi = () => {};
  const venter = new Promise<void>((resolve) => {
    frigi = resolve;
  });
  let kontrollerer = false;
  await page.route(
    '**/api/rekrutteringstreff/*/jobbsoker/sok',
    async (route) => {
      if (route.request().postDataJSON().antallPerSide === 100) {
        kontrollerer = true;
        await venter;
      }
      await route.fallback();
    },
  );
  await page
    .getByRole('button', { name: 'Endre intern status (1)', exact: true })
    .click();
  await expect.poll(() => kontrollerer).toBe(true);
  jobbsøkere[0].aktuellForTreffStatus = AktuellForTreffStatus.KONTAKTET;
  await expect(page.getByText('Kontaktet', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Neste side' }).click();
  await expect(
    page.getByRole('checkbox', {
      name: 'Velg kandidat Eksempel026, Testperson',
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Navn/ }).click();
  await expect(
    page.getByRole('checkbox', {
      name: 'Velg kandidat Eksempel001, Testperson',
      exact: true,
    }),
  ).toBeVisible();
  frigi();
  await expect(
    page
      .getByRole('dialog')
      .getByText('Testperson Eksempel001', { exact: true }),
  ).toBeVisible();
});

test('Statusendring stopper videre kall når tilgangen avvises', async ({
  page,
}) => {
  const jobbsøkere = [lagJobbsøker(1), lagJobbsøker(2)];
  await mockSøk(page, jobbsøkere);
  const forespørsler: string[] = [];
  await page.route('**/jobbsoker/*/aktuell-for-treff-status', async (route) => {
    forespørsler.push(route.request().url());
    await route.fulfill({ status: 403, json: { feil: 'Ingen tilgang' } });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Endre intern status (2)' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Endre intern status',
    exact: true,
  });
  await dialog
    .getByRole('combobox', { name: 'Ny intern status' })
    .selectOption('KONTAKTET');
  await dialog.getByRole('button', { name: 'Lagre intern status' }).click();
  await expect(
    dialog.getByText('Ikke forsøkt: tilgangen må kontrolleres.'),
  ).toBeVisible();
  await expect(
    dialog.getByText('Kunne ikke utføre handlingen: du mangler tilgang.'),
  ).toBeVisible();
  expect(forespørsler).toHaveLength(1);
});

test('Endret utvalg krever ny bekreftelse og sletting sender ikke inviterte', async ({
  page,
}) => {
  const jobbsøkere = [lagJobbsøker(1), lagJobbsøker(2)];
  await mockSøk(page, jobbsøkere);
  const slettede: string[] = [];
  await page.route('**/jobbsoker/*/slett', async (route) => {
    const id = route.request().url().split('/').at(-2);
    if (!id) throw new Error('Mangler ID');
    slettede.push(id);
    await route.fulfill({ status: 200, body: '' });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Slett (2)', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Slett markerte jobbsøkere',
  });
  jobbsøkere[0].status = 'INVITERT';
  await dialog
    .getByRole('button', { name: 'Slett 2 jobbsøkere', exact: true })
    .click();
  await expect(
    dialog.getByText(
      'Utvalget har endret seg. Kontroller listen og bekreft på nytt.',
    ),
  ).toBeVisible();
  expect(slettede).toEqual([]);
  await dialog
    .getByRole('button', { name: 'Slett 1 jobbsøker', exact: true })
    .click();
  await expect(
    dialog.getByText('Slettet fra treffet.', { exact: true }),
  ).toBeVisible();
  expect(slettede).toEqual(['TEST-PERSON-2']);
});

for (const fjernEtterForsøk of [false, true]) {
  test(`Usikkert invitasjonsresultat avmarkerer bare bekreftet innsendte og krever ny bekreftelse (fjernet etter forsøk: ${fjernEtterForsøk})`, async ({
    page,
  }) => {
    const jobbsøkere = [
      lagJobbsøker(1),
      lagJobbsøker(2),
      lagJobbsøker(3),
      lagJobbsøker(4, 'INVITERT'),
    ];
    await mockSøk(page, jobbsøkere);
    const innsendte: string[][] = [];
    let avvis = true;
    await page.route('**/jobbsoker/inviter', async (route) => {
      const body = route.request().postDataJSON() as {
        personTreffIder: string[];
      };
      innsendte.push(body.personTreffIder);
      if (avvis) {
        jobbsøkere[0].status = 'INVITERT';
        jobbsøkere[2].status = 'INVITERT';
        if (fjernEtterForsøk) await route.abort('failed');
        else
          await route.fulfill({
            status: 503,
            json: { feil: 'Ukjent resultat' },
          });
      } else {
        await route.fulfill({ json: {} });
      }
    });
    await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
    await markerAlle(page);
    await page
      .getByRole('button', { name: 'Inviter (3)', exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('button', {
        name: 'Fjern Testperson Eksempel003',
        exact: true,
      })
      .click();
    await dialog.getByRole('checkbox').check();
    await dialog
      .getByRole('button', { name: 'Inviter 2 jobbsøkere', exact: true })
      .click();
    await expect(
      dialog.getByText(/Kunne ikke bekrefte at alle invitasjonene ble sendt/),
    ).toBeVisible();
    expect(innsendte).toHaveLength(1);
    if (fjernEtterForsøk) {
      await dialog
        .getByRole('button', {
          name: 'Fjern Testperson Eksempel001',
          exact: true,
        })
        .click();
    }
    const antallFørKontroll = innsendte.length;
    avvis = false;
    await dialog
      .getByRole('button', { name: 'Kontroller status på nytt' })
      .click();
    await expect(
      dialog.getByText(/Utvalget er kontrollert på nytt/),
    ).toBeVisible();
    expect(innsendte).toHaveLength(antallFørKontroll);
    await expect(
      page.getByRole('button', {
        name: '3 markert',
        exact: true,
        includeHidden: true,
      }),
    ).toHaveCount(1);
    const inviter = dialog.getByRole('button', {
      name: 'Inviter jobbsøkeren',
      exact: true,
    });
    await expect(inviter).toHaveAttribute('aria-disabled', 'true');
    await dialog.getByRole('checkbox').check();
    await inviter.click();
    await expect(dialog).not.toBeVisible();
    expect(innsendte).toEqual([
      ['TEST-PERSON-1', 'TEST-PERSON-2'],
      ['TEST-PERSON-2'],
    ]);
    await expect(
      page.getByRole('button', { name: '2 markert', exact: true }),
    ).toBeVisible();
    for (const index of ['003', '004']) {
      await expect(
        page.getByRole('checkbox', {
          name: `Velg kandidat Eksempel${index}, Testperson`,
          exact: true,
        }),
      ).toBeChecked();
    }
  });
}

test('Dialogen hindrer dobbeltinnsending og lukking mens sletting pågår', async ({
  page,
}) => {
  const jobbsøkere = [lagJobbsøker(1)];
  await mockSøk(page, jobbsøkere);
  let frigi = () => {};
  const venter = new Promise<void>((resolve) => {
    frigi = resolve;
  });
  let antallKall = 0;
  await page.route('**/jobbsoker/*/slett', async (route) => {
    antallKall++;
    await venter;
    await route.fulfill({ status: 200, body: '' });
  });
  await gotoApp(page, '/rekrutteringstreff/publisert?visFane=jobbsøkere');
  await markerAlle(page);
  await page.getByRole('button', { name: 'Slett (1)', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Slett markerte jobbsøkere',
  });
  await dialog
    .getByRole('button', { name: 'Slett 1 jobbsøker', exact: true })
    .dblclick();
  await expect.poll(() => antallKall).toBe(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Avbryt', exact: true }),
  ).toBeDisabled();
  frigi();
  await expect(
    dialog.getByText('Slettet fra treffet.', { exact: true }),
  ).toBeVisible();
  expect(antallKall).toBe(1);
});
