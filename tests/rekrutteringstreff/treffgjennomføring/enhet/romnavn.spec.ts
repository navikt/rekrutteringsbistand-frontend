import { RomnavnSchema } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/romnavn';
import { lagRomvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { expect, test } from '@playwright/test';

const valider = (...navn: (string | null)[]) =>
  RomnavnSchema.safeParse({
    romnavn: navn.map((navn, indeks) => ({ romnummer: indeks + 1, navn })),
  });

const feltMedFeil = (...navn: (string | null)[]) =>
  valider(...navn).error?.issues.map((feil) => feil.path[1]) ?? [];

test('rommet vises med eget navn når det finnes, ellers med nummer', () => {
  const romvisning = lagRomvisning([
    { romnummer: 1, navn: 'Fjorden', jobbsøkere: [] },
    { romnummer: 2, navn: null, jobbsøkere: [] },
    // Eldre backend sender ikke feltet.
    { romnummer: 3, jobbsøkere: [] },
  ]);
  expect([1, 2, 3, 4].map(romvisning)).toEqual([
    'Fjorden',
    'Rom 2',
    'Rom 3',
    'Rom 4',
  ]);
});

test('romnavn trimmes, og bare tomt navn blir null', () => {
  // Et navn likt standardnavnet beholdes, så det ikke endres når rommet får nytt nummer.
  expect(
    valider('  Fjorden ', '   ', 'Rom 3', null).data?.romnavn.map(
      ({ navn }) => navn,
    ),
  ).toEqual(['Fjorden', null, 'Rom 3', null]);
});

test('romnavn kan ha 30 tegn etter trimming og ingen kontrolltegn', () => {
  expect(feltMedFeil(` ${'a'.repeat(30)} `)).toEqual([]);
  expect(feltMedFeil(null, 'a'.repeat(31))).toEqual([1]);
  for (const tegn of ['\n', '\t', '\u0085', '\u2028', '\u2029']) {
    expect(feltMedFeil(`Fjord${tegn}en`)).toEqual([0]);
  }
});

test('rom kan ikke vises likt, heller ikke med standardnavnet til et annet rom', () => {
  expect(feltMedFeil('Fjorden', 'fjorden', null)).toEqual([0, 1]);
  // Bare feltet med egen tekst får feilen.
  expect(feltMedFeil('rom 2', null)).toEqual([0]);
  // Rom 2 har eget navn, så «Rom 2» er ledig. To rom kan også bytte navn.
  expect(feltMedFeil('Rom 2', 'Rom 1')).toEqual([]);
});

test('å skrevet med løst ringtegn blir vanlig å og regnes som samme romnavn', () => {
  expect(valider('Bla\u030a').data?.romnavn[0].navn).toBe('Bl\u00e5');
  expect(feltMedFeil(`${'a'.repeat(29)}a\u030a`)).toEqual([]);
  expect(feltMedFeil('Bl\u00e5', 'Bla\u030a')).toEqual([0, 1]);
});

test('gjentatte og harde mellomrom i romnavn blir ett vanlig mellomrom', () => {
  expect(
    valider('Store  \u00a0 salen', 'Rom  2').data?.romnavn.map(
      ({ navn }) => navn,
    ),
  ).toEqual(['Store salen', 'Rom 2']);
  expect(feltMedFeil('Rom  2', null)).toEqual([0]);
  expect(feltMedFeil('Rom\u00a02', null)).toEqual([0]);
});
