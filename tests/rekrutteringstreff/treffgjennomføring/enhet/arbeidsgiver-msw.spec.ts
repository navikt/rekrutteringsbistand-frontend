import { lagTreffgjennomføring } from './testdata';
import { workOpArbeidsgivere } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/arbeidsgivereMock';
import {
  ArbeidsgiverSchema,
  ArbeidsgivereSchema,
} from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivere';
import { ArbeidsgiverMedBehovSchema } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivereMedBehov';
import { FormidlingListeSchema } from '@/app/api/rekrutteringstreff/[...slug]/formidling/useFormidlinger';
import { lagArbeidsgiverRotasjon } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockDomene.msw';
import {
  TreffgjennomføringSchema,
  type TreffgjennomføringDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { PLAYWRIGHT_MSW_SCOPE_COOKIE } from '@/app/api/rekrutteringstreff/mswScope';
import {
  ArbeidsgiversBehovStore,
  arbeidsgiverStore,
  treffgjennomføringStore,
} from '@/app/api/rekrutteringstreff/mswState';
import {
  generellSlettesperretekst,
  lagSlettArbeidsgiverFeilmelding,
  ukjentSlettefeiltekst,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/arbeidsgiver/slettArbeidsgiverFeilmelding';
import { fårJobbsøkereNyttRomVedSletting } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { mswHandlers } from '@/mocks/handlers';
import { RekbisError } from '@/util/rekbisError';
import { expect, test } from '@playwright/test';
import { setupServer } from 'msw/node';

const server = setupServer(...mswHandlers);
const treffId = 'workop';
const arbeidsgiverIder = workOpArbeidsgivere().map(
  (ag) => ag.arbeidsgiverTreffId!,
);
const personTreffId = 'mock-js-001';
const arbeidsgiverTreffId = arbeidsgiverIder[0];
const tomVurdering = {
  personTreffId,
  arbeidsgiverTreffId,
  vurderingsstatus: null,
  vurderingsnotat: [],
  avtaltIntervju: false,
  avtaltIntervjuDato: null,
  jobbtilbud: false,
};

test.beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
test.afterAll(() => server.close());
test.beforeEach(() => {
  arbeidsgiverStore.clear();
  ArbeidsgiversBehovStore.clear();
  treffgjennomføringStore.clear();
});

const kall = (
  sti: string,
  method = 'GET',
  body?: unknown,
  scope?: string,
  id = treffId,
) =>
  fetch(`http://localhost/api/rekrutteringstreff/${id}${sti}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(scope ? { cookie: `${PLAYWRIGHT_MSW_SCOPE_COOKIE}=${scope}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const hent = async (scope?: string) => {
  const svar = await kall(
    '/treffgjennomforing-og-oppfolging',
    'GET',
    undefined,
    scope,
  );
  expect(svar.status).toBe(200);
  return TreffgjennomføringSchema.parse(await svar.json());
};

const startMøteplan = async (scope?: string) => {
  const svar = await kall(
    '/treffgjennomforing/moteoppsett',
    'PUT',
    {
      starttidspunkt: '10:00',
      varighetPerMøteMinutter: 10,
    },
    scope,
  );
  expect(svar.status).toBe(200);
  return TreffgjennomføringSchema.parse(await svar.json());
};

const opprett = async (medBehov: boolean, scope?: string) => {
  const svar = await kall(
    medBehov ? '/arbeidsgiver-med-behov' : '/arbeidsgiver',
    'POST',
    {
      organisasjonsnummer: 'TEST-ORG-NY-ARBEIDSGIVER',
      navn: 'Fiktiv ny testbedrift',
      behov: {
        samledeKvalifikasjoner: [],
        arbeidssprak: ['Norsk'],
        antall: 1,
        ansettelsesformer: ['Fast'],
        personligeEgenskaper: [],
      },
    },
    scope,
  );
  expect(svar.status).toBe(201);
  const body: unknown = await svar.json();
  const id = medBehov
    ? ArbeidsgiverMedBehovSchema.parse(body).arbeidsgiverTreffId
    : ArbeidsgiverSchema.parse(body).arbeidsgiverTreffId;
  expect(id).toBeTruthy();
  return id!;
};

const lagre = (overstyringer: Partial<TreffgjennomføringDTO>) => {
  const data = lagTreffgjennomføring({
    rekrutteringstreffId: treffId,
    antallRom: 5,
    oppmøte: [personTreffId],
    ...overstyringer,
  });
  treffgjennomføringStore.set(`default:${treffId}`, data);
  return data;
};

for (const medBehov of [false, true]) {
  test(`tillegg ${medBehov ? 'med' : 'uten'} behov gir tomt rom og støtter hele gjennomføringen`, async () => {
    const før = await startMøteplan();
    const nyId = await opprett(medBehov);
    const etter = await hent();
    expect(etter.rom.slice(0, 5)).toEqual(før.rom);
    expect(etter.antallRom).toBe(6);
    expect(etter.rom[5]).toEqual({ romnummer: 6, navn: null, jobbsøkere: [] });
    expect(etter.arbeidsgiverRekkefølge[5]).toEqual({
      arbeidsgiverTreffId: nyId,
      førsteRomnummer: 6,
    });

    expect(
      (
        await kall(`/treffgjennomforing/romfordeling/${personTreffId}`, 'PUT', {
          romnummer: 6,
        })
      ).status,
    ).toBe(200);
    expect((await hent()).rom[5].jobbsøkere).toEqual([personTreffId]);
    expect(
      (await kall('/treffgjennomforing/romfordeling/fordel', 'POST')).status,
    ).toBe(200);
    const fordelt = await hent();
    expect(
      fordelt.rom.every((rom) => [3, 4].includes(rom.jobbsøkere.length)),
    ).toBe(true);
    expect(fordelt.rom.flatMap((rom) => rom.jobbsøkere).sort()).toEqual(
      [...før.oppmøte].sort(),
    );

    expect(
      (
        await kall('/treffgjennomforing/interesse', 'PUT', {
          personTreffId,
          arbeidsgiverTreffId: nyId,
          interessert: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (await kall('/treffgjennomforing/intervjufordeling/fordel', 'POST'))
        .status,
    ).toBe(200);
    expect(
      (
        await kall('/oppfolging/vurderinger', 'PUT', {
          ...tomVurdering,
          arbeidsgiverTreffId: nyId,
          vurderingsstatus: 'AKTUELL',
        })
      ).status,
    ).toBe(200);
    const vurdert = await hent();
    expect(vurdert.interesser).toContainEqual({
      personTreffId,
      arbeidsgiverTreffId: nyId,
    });
    expect(vurdert.intervjufordelinger).toContainEqual({
      arbeidsgiverTreffId: nyId,
      inkludertePersonTreffIder: [personTreffId],
      ekskludertePersonTreffIder: [],
    });
    expect(vurdert.vurderinger[0].arbeidsgiverTreffId).toBe(nyId);
  });

  test(`tillegg ${medBehov ? 'med' : 'uten'} behov før møteplan oppdaterer antallet uten å starte romfordeling`, async () => {
    lagre({});
    await opprett(medBehov);
    expect(await hent()).toMatchObject({
      antallRom: 6,
      rom: [],
      arbeidsgiverRekkefølge: [],
    });
    expect((await startMøteplan()).rom).toHaveLength(6);
  });
}

type Antallfelt =
  'personerIRom' | 'interesser' | 'intervjufordelinger' | 'vurderinger';
const ingenSperrer: Record<Antallfelt, number> = {
  personerIRom: 0,
  interesser: 0,
  intervjufordelinger: 0,
  vurderinger: 0,
};

const sperrer: {
  navn: string;
  navnSuffiks?: string;
  data: Partial<TreffgjennomføringDTO>;
  hint: string;
  antall: Partial<Record<Antallfelt, number>>;
}[] = [
  {
    navn: 'personer i rom',
    navnSuffiks: ' etter lagret møteoppsett',
    data: {
      gjeldendeSteg: 'ROM',
      rom: [{ romnummer: 1, jobbsøkere: [personTreffId] }],
      arbeidsgiverRekkefølge: [{ arbeidsgiverTreffId, førsteRomnummer: 1 }],
    },
    hint: 'Flytt personene ut av arbeidsgiverens rom først.',
    antall: { personerIRom: 1 },
  },
  {
    navn: 'interesser',
    data: { interesser: [{ personTreffId, arbeidsgiverTreffId }] },
    hint: 'Fjern registrerte interesser først.',
    antall: { interesser: 1 },
  },
  ...[true, false].map((inkludert) => ({
    navn: inkludert
      ? 'inkludert intervjufordeling'
      : 'ekskludert intervjufordeling',
    data: {
      intervjufordelinger: [
        {
          arbeidsgiverTreffId,
          inkludertePersonTreffIder: inkludert ? [personTreffId] : [],
          ekskludertePersonTreffIder: inkludert ? [] : [personTreffId],
        },
      ],
    },
    hint: 'Fjern registrerte intervjufordelinger først.',
    antall: { intervjufordelinger: 1 },
  })),
  {
    navn: 'jobbtilbud uten vurderingsstatus',
    data: { vurderinger: [{ ...tomVurdering, jobbtilbud: true }] },
    hint: 'Nullstill registrerte vurderinger først.',
    antall: { vurderinger: 1 },
  },
];

for (const { navn, navnSuffiks = '', data, hint, antall } of sperrer) {
  test(`sletting blokkeres med ${navn}${navnSuffiks} og endrer ingen data`, async () => {
    const før = lagre(data);
    const svar = await kall(`/arbeidsgiver/${arbeidsgiverTreffId}`, 'DELETE');
    expect(svar.status).toBe(409);
    expect(await svar.json()).toEqual({
      type: 'about:blank',
      title: 'ArbeidsgiverKanIkkeSlettesException',
      status: 409,
      detail:
        'Arbeidsgiveren har registreringer i treffgjennomføringen og kan derfor ikke slettes.',
      instance: `/api/rekrutteringstreff/${treffId}/arbeidsgiver/${arbeidsgiverTreffId}`,
      timestamp: expect.any(String),
      traceid: '00000000000000000000000000000000',
      feil: 'Arbeidsgiveren har registreringer i treffgjennomføringen og kan derfor ikke slettes.',
      hint,
      ...ingenSperrer,
      ...antall,
    });
    expect(await hent()).toEqual(før);
    const arbeidsgivere = ArbeidsgivereSchema.parse(
      await (await kall('/arbeidsgiver')).json(),
    );
    expect(arbeidsgivere).toEqual(workOpArbeidsgivere());
  });
}

test('samler handlingene for alle slettesperrene i ProblemDetails-hintet', async () => {
  const før = lagre({
    gjeldendeSteg: 'ROM',
    oppmøte: [personTreffId, 'mock-js-002'],
    rom: [{ romnummer: 1, jobbsøkere: [personTreffId, 'mock-js-002'] }],
    arbeidsgiverRekkefølge: [{ arbeidsgiverTreffId, førsteRomnummer: 1 }],
    interesser: [{ personTreffId, arbeidsgiverTreffId }],
    intervjufordelinger: [
      {
        arbeidsgiverTreffId,
        inkludertePersonTreffIder: [personTreffId],
        ekskludertePersonTreffIder: ['mock-js-002'],
      },
    ],
    vurderinger: [{ ...tomVurdering, jobbtilbud: true }],
  });
  const svar = await kall(`/arbeidsgiver/${arbeidsgiverTreffId}`, 'DELETE');
  expect(svar.status).toBe(409);
  expect(await svar.json()).toEqual({
    type: 'about:blank',
    title: 'ArbeidsgiverKanIkkeSlettesException',
    status: 409,
    detail:
      'Arbeidsgiveren har registreringer i treffgjennomføringen og kan derfor ikke slettes.',
    instance: `/api/rekrutteringstreff/${treffId}/arbeidsgiver/${arbeidsgiverTreffId}`,
    timestamp: expect.any(String),
    traceid: '00000000000000000000000000000000',
    feil: 'Arbeidsgiveren har registreringer i treffgjennomføringen og kan derfor ikke slettes.',
    hint: 'Flytt personene ut av arbeidsgiverens rom og fjern registrerte interesser og fjern registrerte intervjufordelinger og nullstill registrerte vurderinger først.',
    // Intervjufordelinger telles per jobbsøker, både inkluderte og ekskluderte, som i backend.
    personerIRom: 2,
    interesser: 1,
    intervjufordelinger: 2,
    vurderinger: 1,
  });
  expect(await hent()).toEqual(før);
});

test('sletting før møteoppsettet fjerner startrommet og fordeler personene på rommene med færrest', async () => {
  const rotasjon = lagArbeidsgiverRotasjon(arbeidsgiverIder);
  const før = lagre({
    oppmøte: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
    rom: [
      { romnummer: 1, jobbsøkere: ['a', 'b'] },
      { romnummer: 2, navn: 'Fjorden', jobbsøkere: ['c', 'd'] },
      { romnummer: 3, navn: 'Fjellet', jobbsøkere: ['e'] },
      { romnummer: 4, navn: null, jobbsøkere: ['f', 'g'] },
      { romnummer: 5, navn: 'Skogen', jobbsøkere: ['h'] },
    ],
    arbeidsgiverRekkefølge: rotasjon,
  });
  expect(fårJobbsøkereNyttRomVedSletting(før, arbeidsgiverIder[1])).toBe(true);
  expect(
    fårJobbsøkereNyttRomVedSletting(
      { ...før, gjeldendeSteg: 'ROM' },
      arbeidsgiverIder[1],
    ),
  ).toBe(false);

  expect(
    (await kall(`/arbeidsgiver/${arbeidsgiverIder[1]}`, 'DELETE')).status,
  ).toBe(204);
  const etter = await hent();
  expect(etter.antallRom).toBe(4);
  expect(etter.gjeldendeSteg).toBe('OPPMØTE');
  // c går til rom 2 (tidligere 3) og d til rom 4 (tidligere 5): begge hadde én
  // person, og laveste romnummer vinner ved likt. Navnene følger rommene.
  expect(etter.rom).toEqual([
    { romnummer: 1, jobbsøkere: ['a', 'b'] },
    { romnummer: 2, navn: 'Fjellet', jobbsøkere: ['e', 'c'] },
    { romnummer: 3, navn: null, jobbsøkere: ['f', 'g'] },
    { romnummer: 4, navn: 'Skogen', jobbsøkere: ['h', 'd'] },
  ]);
  expect(etter.arbeidsgiverRekkefølge).toEqual(
    lagArbeidsgiverRotasjon(
      arbeidsgiverIder.filter((id) => id !== arbeidsgiverIder[1]),
    ),
  );
  expect(etter.oppmøte).toEqual(før.oppmøte);
});

for (const { mangler, feil, forbered } of [
  {
    mangler: 'fremmøtte',
    feil: 'Minst én jobbsøker må være registrert møtt',
    forbered: () => lagre({ oppmøte: [], rom: [] }),
  },
  {
    mangler: 'arbeidsgivere',
    feil: 'Treffet må ha minst én arbeidsgiver',
    forbered: () => {
      arbeidsgiverStore.set(`default:${treffId}`, []);
      return lagre({
        rom: [{ romnummer: 1, jobbsøkere: [personTreffId] }],
      });
    },
  },
]) {
  test(`første lagring av møteoppsett uten ${mangler} gir 400 uten endringer`, async () => {
    const før = forbered();
    const svar = await kall('/treffgjennomforing/moteoppsett', 'PUT', {
      starttidspunkt: '10:00',
      varighetPerMøteMinutter: 10,
    });
    expect(svar.status).toBe(400);
    expect(await svar.json()).toMatchObject({ feil });
    const etter = await hent();
    expect(etter.gjeldendeSteg).toBe('OPPMØTE');
    expect(etter.rom).toEqual(før.rom);
    expect(etter.arbeidsgiverRekkefølge).toEqual(før.arbeidsgiverRekkefølge);
  });
}

test('to slettinger på rad fordeler personene etter deltakernummer, ikke etter lagret rekkefølge', async () => {
  lagre({
    oppmøte: ['a', 'b', 'c', 'd', 'e'],
    deltakernummer: ['a', 'b', 'c', 'd', 'e'].map((p, indeks) => ({
      personTreffId: p,
      deltakernummer: indeks + 1,
    })),
    rom: [
      { romnummer: 1, jobbsøkere: ['b'] },
      { romnummer: 2, jobbsøkere: ['a'] },
      { romnummer: 3, jobbsøkere: ['c'] },
      { romnummer: 4, jobbsøkere: ['d'] },
      { romnummer: 5, jobbsøkere: ['e'] },
    ],
    arbeidsgiverRekkefølge: lagArbeidsgiverRotasjon(arbeidsgiverIder),
  });

  const romFor = (data: TreffgjennomføringDTO) =>
    Object.fromEntries(
      data.rom.flatMap((rom) => rom.jobbsøkere.map((p) => [p, rom.romnummer])),
    );

  // Rom 2 fjernes, og a legges i Rom 1 etter b.
  expect(
    (await kall(`/arbeidsgiver/${arbeidsgiverIder[1]}`, 'DELETE')).status,
  ).toBe(204);
  const mellom = await hent();
  expect(romFor(mellom)).toEqual({ a: 1, b: 1, c: 2, d: 3, e: 4 });

  // Rom 1 fjernes. Etter deltakernummer går a først, til det nye Rom 1, og b
  // til Rom 2, slik backend og forhåndsberegningen gjør.
  expect(fårJobbsøkereNyttRomVedSletting(mellom, arbeidsgiverIder[0])).toBe(
    true,
  );
  expect(
    (await kall(`/arbeidsgiver/${arbeidsgiverIder[0]}`, 'DELETE')).status,
  ).toBe(204);
  expect(romFor(await hent())).toEqual({ a: 1, c: 1, b: 2, d: 2, e: 3 });
});

test('etter lagret møteoppsett advarer slettingen om ny nummerering, men ikke når startrommet eller registreringer sperrer', async () => {
  const romfordeling: Partial<TreffgjennomføringDTO> = {
    antallRom: 3,
    gjeldendeSteg: 'ROM',
    oppmøte: ['a', 'b'],
    deltakernummer: [
      { personTreffId: 'a', deltakernummer: 1 },
      { personTreffId: 'b', deltakernummer: 2 },
    ],
    rom: [
      { romnummer: 1, jobbsøkere: ['a'] },
      { romnummer: 2, jobbsøkere: [] },
      { romnummer: 3, jobbsøkere: ['b'] },
    ],
    arbeidsgiverRekkefølge: lagArbeidsgiverRotasjon(
      arbeidsgiverIder.slice(0, 3),
    ),
  };
  const slettes = arbeidsgiverIder[1];

  // Arbeidsgiveren har en interesse, så backend avviser slettingen med 409.
  // Da bytter ingen rom, og advarselen vises ikke.
  const medInteresse = lagre({
    ...romfordeling,
    interesser: [{ personTreffId: 'b', arbeidsgiverTreffId: slettes }],
  });
  expect(fårJobbsøkereNyttRomVedSletting(medInteresse, slettes)).toBe(false);
  const avvist = await kall(`/arbeidsgiver/${slettes}`, 'DELETE');
  expect(avvist.status).toBe(409);
  expect(await avvist.json()).toMatchObject({
    title: 'ArbeidsgiverKanIkkeSlettesException',
    personerIRom: 0,
    interesser: 1,
    intervjufordelinger: 0,
    vurderinger: 0,
  });
  expect(await hent()).toEqual(medInteresse);

  // a sitter i Rom 1, så backend avviser slettingen av den første med 409.
  const utenInteresse = lagre(romfordeling);
  expect(
    fårJobbsøkereNyttRomVedSletting(utenInteresse, arbeidsgiverIder[0]),
  ).toBe(false);
  // Uten interesse fjernes tomt Rom 2, og b går fra Rom 3 til Rom 2.
  expect(fårJobbsøkereNyttRomVedSletting(utenInteresse, slettes)).toBe(true);
  expect((await kall(`/arbeidsgiver/${slettes}`, 'DELETE')).status).toBe(204);
  const etter = await hent();
  expect(etter.rom.find((rom) => rom.jobbsøkere.includes('b'))?.romnummer).toBe(
    2,
  );
});

test('advarer bare når noen jobbsøker får nytt romnummer før møteoppsettet', () => {
  const nummer = (...personer: string[]) =>
    personer.map((personTreffId, indeks) => ({
      personTreffId,
      deltakernummer: indeks + 1,
    }));
  const data = lagTreffgjennomføring({
    antallRom: 3,
    oppmøte: ['a'],
    deltakernummer: nummer('a'),
    rom: [
      { romnummer: 1, jobbsøkere: ['a'] },
      { romnummer: 2, jobbsøkere: [] },
      { romnummer: 3, jobbsøkere: [] },
    ],
    arbeidsgiverRekkefølge: lagArbeidsgiverRotasjon(
      arbeidsgiverIder.slice(0, 3),
    ),
  });
  // Tomt startrom og bare tomme rom over: ingen får nytt romnummer.
  expect(fårJobbsøkereNyttRomVedSletting(data, arbeidsgiverIder[1])).toBe(
    false,
  );
  // Rom 1 fjernes, og den eneste personen havner i det nye Rom 1.
  expect(fårJobbsøkereNyttRomVedSletting(data, arbeidsgiverIder[0])).toBe(
    false,
  );
  // Rom 3 blir Rom 2.
  const medPersonOver = {
    ...data,
    oppmøte: ['a', 'b'],
    deltakernummer: nummer('a', 'b'),
    rom: [...data.rom.slice(0, 2), { romnummer: 3, jobbsøkere: ['b'] }],
  };
  expect(
    fårJobbsøkereNyttRomVedSletting(medPersonOver, arbeidsgiverIder[1]),
  ).toBe(true);
  // Rommet har eget navn, så intervjukortet stemmer selv om nummeret endres.
  expect(
    fårJobbsøkereNyttRomVedSletting(
      {
        ...medPersonOver,
        rom: medPersonOver.rom.map((rom) =>
          rom.romnummer === 3 ? { ...rom, navn: 'Fjorden' } : rom,
        ),
      },
      arbeidsgiverIder[1],
    ),
  ).toBe(false);
  // Personen blir i Rom 1, men navnet på det gamle rommet forsvinner.
  expect(
    fårJobbsøkereNyttRomVedSletting(
      {
        ...data,
        rom: [{ ...data.rom[0], navn: 'Fjorden' }, ...data.rom.slice(1)],
      },
      arbeidsgiverIder[0],
    ),
  ).toBe(true);
  // To personer i Rom 1: den første blir i nye Rom 1, den andre går til Rom 2.
  const toIStartrommet = {
    ...data,
    oppmøte: ['a', 'b'],
    deltakernummer: nummer('a', 'b'),
    rom: [{ romnummer: 1, jobbsøkere: ['a', 'b'] }, ...data.rom.slice(1)],
  };
  expect(
    fårJobbsøkereNyttRomVedSletting(toIStartrommet, arbeidsgiverIder[0]),
  ).toBe(true);
  expect(fårJobbsøkereNyttRomVedSletting(data, 'ukjent')).toBe(false);
  expect(fårJobbsøkereNyttRomVedSletting(undefined, arbeidsgiverIder[0])).toBe(
    false,
  );
});

test('advarer ikke når deltakernummer mangler og ingen får nytt romnummer', () => {
  // To personer i Rom 1, tomt Rom 2. Rom 1 slettes, og begge havner i det nye
  // Rom 1. Backend plasserer i oppmøterekkefølgen, som DTO-en beholder.
  const data = lagTreffgjennomføring({
    antallRom: 2,
    oppmøte: ['a', 'b'],
    deltakernummer: [],
    rom: [
      { romnummer: 1, jobbsøkere: ['a', 'b'] },
      { romnummer: 2, jobbsøkere: [] },
    ],
    arbeidsgiverRekkefølge: lagArbeidsgiverRotasjon(
      arbeidsgiverIder.slice(0, 2),
    ),
  });
  expect(fårJobbsøkereNyttRomVedSletting(data, arbeidsgiverIder[0])).toBe(
    false,
  );
});

const slettefeil = (statuskode: number, details: unknown) =>
  new RekbisError({
    message: 'Konflikt i dataene',
    statuskode,
    details: typeof details === 'string' ? details : JSON.stringify(details),
    skjulLogger: true,
  });

const sperre = (antall: Partial<Record<Antallfelt, number>>) =>
  slettefeil(409, {
    title: 'ArbeidsgiverKanIkkeSlettesException',
    ...ingenSperrer,
    ...antall,
  });

test('slettefeilen nevner jobbsøkerne i startrommet med entall og uten romnummer når rommet er ukjent', () => {
  expect(lagSlettArbeidsgiverFeilmelding(sperre({ personerIRom: 1 }))).toBe(
    '1 jobbsøker sitter i rommet der arbeidsgiveren starter. Flytt jobbsøkeren til et annet rom under Rom og rotasjon før du sletter arbeidsgiveren.',
  );
});

test('slettefeilen nevner bare registreringstypene som finnes', () => {
  expect(
    lagSlettArbeidsgiverFeilmelding(sperre({ interesser: 2, vurderinger: 1 })),
  ).toBe(
    'Arbeidsgiveren har 2 registrerte interesser og 1 registrert vurdering. Fjern registreringene før du sletter arbeidsgiveren.',
  );
  expect(
    lagSlettArbeidsgiverFeilmelding(
      sperre({ personerIRom: 3, intervjufordelinger: 1 }),
      'Rom 2',
    ),
  ).toBe(
    '3 jobbsøkere sitter i Rom 2, der arbeidsgiveren starter. Arbeidsgiveren har 1 registrert intervjufordeling. Flytt jobbsøkerne til andre rom under Rom og rotasjon, og fjern registreringen før du sletter arbeidsgiveren.',
  );
});

test('slettefeilen bruker den generelle teksten når detaljene mangler eller er ugyldige', () => {
  // Eldre backend uten antall.
  expect(
    lagSlettArbeidsgiverFeilmelding(
      slettefeil(409, {
        title: 'ArbeidsgiverKanIkkeSlettesException',
        hint: 'Fjern registrerte interesser først.',
      }),
      'Rom 1',
    ),
  ).toBe(generellSlettesperretekst);
  expect(lagSlettArbeidsgiverFeilmelding(sperre({ interesser: -1 }))).toBe(
    generellSlettesperretekst,
  );
  expect(lagSlettArbeidsgiverFeilmelding(sperre({}))).toBe(
    generellSlettesperretekst,
  );
  // Siste arbeidsgiver gir også 409, men uten antall.
  expect(
    lagSlettArbeidsgiverFeilmelding(
      slettefeil(409, {
        ...ingenSperrer,
        interesser: 1,
        title: 'SisteArbeidsgiverKanIkkeSlettesException',
      }),
    ),
  ).toBe(generellSlettesperretekst);
  expect(lagSlettArbeidsgiverFeilmelding(slettefeil(409, 'ikke json'))).toBe(
    generellSlettesperretekst,
  );
  expect(
    lagSlettArbeidsgiverFeilmelding(
      slettefeil(500, { title: 'ArbeidsgiverKanIkkeSlettesException' }),
    ),
  ).toBe(ukjentSlettefeiltekst);
});

test('sletter tomt mellomrom og bevarer de andre rommene og registreringene', async () => {
  const før = await startMøteplan();
  for (const person of før.rom[1].jobbsøkere) {
    expect(
      (
        await kall(`/treffgjennomforing/romfordeling/${person}`, 'PUT', {
          romnummer: 1,
        })
      ).status,
    ).toBe(200);
  }
  expect(
    (
      await kall('/treffgjennomforing/interesse', 'PUT', {
        personTreffId,
        arbeidsgiverTreffId,
        interessert: true,
      })
    ).status,
  ).toBe(200);
  const tømt = await hent();
  expect(
    (await kall(`/arbeidsgiver/${arbeidsgiverIder[1]}`, 'DELETE')).status,
  ).toBe(204);
  const etter = await hent();
  expect(etter.antallRom).toBe(4);
  expect(etter.rom).toEqual(
    tømt.rom
      .filter((rom) => rom.romnummer !== 2)
      .map((rom) => ({
        ...rom,
        romnummer: rom.romnummer > 2 ? rom.romnummer - 1 : rom.romnummer,
      })),
  );
  expect(etter.arbeidsgiverRekkefølge).toEqual(
    lagArbeidsgiverRotasjon(
      arbeidsgiverIder.filter((id) => id !== arbeidsgiverIder[1]),
    ),
  );
  expect(etter.interesser).toEqual(tømt.interesser);
  expect(etter.oppmøte).toEqual(før.oppmøte);
});

test('slettet arbeidsgiver kan legges til igjen for interesse og intervju uten å flytte jobbsøkere', async () => {
  await startMøteplan();
  const id = await opprett(true);
  expect((await kall(`/arbeidsgiver/${id}`, 'DELETE')).status).toBe(204);
  const etterSletting = await hent();
  expect(
    etterSletting.arbeidsgiverRekkefølge.map((rad) => rad.arbeidsgiverTreffId),
  ).not.toContain(id);

  const nyId = await opprett(true);
  const etterTillegg = await hent();
  expect(etterTillegg.rom.slice(0, 5)).toEqual(etterSletting.rom);
  expect(etterTillegg.rom[5]).toEqual({
    romnummer: 6,
    navn: null,
    jobbsøkere: [],
  });
  expect(etterTillegg.oppmøte).toEqual(etterSletting.oppmøte);
  expect(
    (
      await kall('/treffgjennomforing/interesse', 'PUT', {
        personTreffId,
        arbeidsgiverTreffId: nyId,
        interessert: true,
      })
    ).status,
  ).toBe(200);
  expect(
    (await kall('/treffgjennomforing/intervjufordeling/fordel', 'POST')).status,
  ).toBe(200);
  expect((await hent()).intervjufordelinger).toContainEqual({
    arbeidsgiverTreffId: nyId,
    inkludertePersonTreffIder: [personTreffId],
    ekskludertePersonTreffIder: [],
  });
});

test('flere tillegg og sletting uten mellomliggende lesing gir unike sammenhengende rom', async () => {
  const før = await startMøteplan();
  const første = await opprett(false);
  const andre = await opprett(true);
  expect(første).not.toBe(andre);
  expect((await kall(`/arbeidsgiver/${første}`, 'DELETE')).status).toBe(204);
  const tredje = await opprett(true);
  const etter = await hent();
  expect(etter.rom.slice(0, 5)).toEqual(før.rom);
  expect(etter.rom.slice(5)).toEqual([
    { romnummer: 6, navn: null, jobbsøkere: [] },
    { romnummer: 7, navn: null, jobbsøkere: [] },
  ]);
  expect(etter.arbeidsgiverRekkefølge.slice(5)).toEqual([
    { arbeidsgiverTreffId: andre, førsteRomnummer: 6 },
    { arbeidsgiverTreffId: tredje, førsteRomnummer: 7 },
  ]);
});

test('sen fremmøtt beholder rommet når arbeidsgiver legges til', async () => {
  await startMøteplan();
  expect(
    (
      await kall('/treffgjennomforing/oppmote', 'PUT', {
        personTreffId: 'mock-js-sen',
        møtt: true,
      })
    ).status,
  ).toBe(200);
  const før = await hent();
  await opprett(true);
  const etter = await hent();
  expect(etter.rom.slice(0, 5)).toEqual(før.rom);
  expect(etter.rom[5].jobbsøkere).toEqual([]);
});

test('tillegg og sletting bruker samme scope som gjennomføringen', async () => {
  const urørt = await startMøteplan('annen-test');
  await startMøteplan('denne-test');
  const nyId = await opprett(true, 'denne-test');
  expect((await hent('denne-test')).antallRom).toBe(6);
  expect(await hent('annen-test')).toEqual(urørt);
  expect(
    (
      await kall(
        `/arbeidsgiver/${arbeidsgiverTreffId}`,
        'DELETE',
        undefined,
        'denne-test',
      )
    ).status,
  ).toBe(409);
  expect(
    (await kall(`/arbeidsgiver/${nyId}`, 'DELETE', undefined, 'denne-test'))
      .status,
  ).toBe(204);
  expect(await hent('annen-test')).toEqual(urørt);
  expect((await hent('denne-test')).antallRom).toBe(5);
});

test('tomme vurderinger og fordelinger blokkerer ikke sletting', async () => {
  lagre({
    vurderinger: [tomVurdering],
    intervjufordelinger: [
      {
        arbeidsgiverTreffId,
        inkludertePersonTreffIder: [],
        ekskludertePersonTreffIder: [],
      },
    ],
  });
  expect(
    (await kall(`/arbeidsgiver/${arbeidsgiverTreffId}`, 'DELETE')).status,
  ).toBe(204);
  expect(await hent()).toMatchObject({
    antallRom: 4,
    vurderinger: [],
    intervjufordelinger: [],
    rom: [],
  });
});

test('formidling alene blokkerer ikke sletting og bevares etterpå', async () => {
  const sti = '/formidling/liste/alle';
  const før = FormidlingListeSchema.parse(await (await kall(sti)).json());
  const id = før[0].arbeidsgiverTreffId;
  expect(id).toBeTruthy();
  expect((await kall(`/arbeidsgiver/${id}`, 'DELETE')).status).toBe(204);
  expect(await (await kall(sti)).json()).toEqual(før);
});

test('sletting av ukjent arbeidsgiver gir 404 uten endringer', async () => {
  const før = await startMøteplan();
  expect((await kall('/arbeidsgiver/finnes-ikke', 'DELETE')).status).toBe(404);
  expect(await hent()).toEqual(før);
});

test('GET, sletting og ny GET bruker samme tilstand, så lavere rom beholder numrene', async () => {
  const før = await hent();
  const slettes = før.arbeidsgiverRekkefølge.find(
    (rad) => rad.førsteRomnummer === 3,
  )!.arbeidsgiverTreffId;
  const lavere = før.rom.filter((rom) => rom.romnummer < 3);
  expect(lavere.flatMap((rom) => rom.jobbsøkere).length).toBeGreaterThan(0);
  const varsel = fårJobbsøkereNyttRomVedSletting(før, slettes);

  expect((await kall(`/arbeidsgiver/${slettes}`, 'DELETE')).status).toBe(204);
  const etter = await hent();
  for (const rom of lavere) {
    for (const person of rom.jobbsøkere) {
      expect(
        etter.rom.find((rad) => rad.jobbsøkere.includes(person))?.romnummer,
      ).toBe(rom.romnummer);
    }
  }
  // Frontendens forhåndsberegning stemmer med det som faktisk skjedde.
  const romFør = new Map(
    før.rom.flatMap((rom) => rom.jobbsøkere.map((p) => [p, rom.romnummer])),
  );
  const endret = etter.rom.some((rom) =>
    rom.jobbsøkere.some((p) => romFør.get(p) !== rom.romnummer),
  );
  expect(varsel).toBe(endret);
});

test('siste arbeidsgiver gir egen 409 før registreringene, uten antall', async () => {
  const [eneste] = workOpArbeidsgivere();
  arbeidsgiverStore.set(`default:${treffId}`, [eneste]);
  lagre({
    interesser: [
      { personTreffId, arbeidsgiverTreffId: eneste.arbeidsgiverTreffId! },
    ],
  });
  const svar = await kall(
    `/arbeidsgiver/${eneste.arbeidsgiverTreffId}`,
    'DELETE',
  );
  expect(svar.status).toBe(409);
  const body = (await svar.json()) as Record<string, unknown>;
  expect(body.title).toBe('SisteArbeidsgiverKanIkkeSlettesException');
  for (const felt of [
    'personerIRom',
    'interesser',
    'intervjufordelinger',
    'vurderinger',
    'hint',
  ]) {
    expect(body).not.toHaveProperty(felt);
  }
  expect(
    ArbeidsgivereSchema.parse(await (await kall('/arbeidsgiver')).json()),
  ).toEqual([eneste]);
});

test('vanlig treff får ingen intervjufordeling når interesse registreres etter vurderingen', async () => {
  const vanligTreff = 'test-vanlig-treff';
  treffgjennomføringStore.set(
    `default:${vanligTreff}`,
    lagTreffgjennomføring({
      rekrutteringstreffId: vanligTreff,
      antallRom: 1,
      gjeldendeSteg: 'VURDERING',
      oppmøte: [personTreffId],
    }),
  );

  const svar = await kall(
    '/treffgjennomforing/interesse',
    'PUT',
    {
      personTreffId,
      arbeidsgiverTreffId: 'ag-treff-mock-1',
      interessert: true,
    },
    undefined,
    vanligTreff,
  );

  expect(svar.status).toBe(200);
  const etter = TreffgjennomføringSchema.parse(await svar.json());
  expect(etter.interesser).toHaveLength(1);
  expect(etter.intervjufordelinger).toEqual([]);
});

const lagreRomnavn = (navn: (string | null)[]) =>
  kall('/treffgjennomforing/romnavn', 'PUT', {
    romnavn: navn.map((navn, indeks) => ({ romnummer: indeks + 1, navn })),
  });

test('romnavnene erstattes samlet og overlever flytting, ny fordeling og ny arbeidsgiver', async () => {
  await startMøteplan();
  const navn = async () => (await hent()).rom.map((rom) => rom.navn);

  expect(
    (await lagreRomnavn([' Fjorden ', 'Fjellet', ' ', 'rom 4', null])).status,
  ).toBe(200);
  expect(await navn()).toEqual(['Fjorden', 'Fjellet', null, 'rom 4', null]);

  // To rom kan bytte navn i samme lagring.
  expect(
    (await lagreRomnavn(['Fjellet', 'Fjorden', null, null, null])).status,
  ).toBe(200);
  expect(
    (
      await kall(`/treffgjennomforing/romfordeling/${personTreffId}`, 'PUT', {
        romnummer: 5,
      })
    ).status,
  ).toBe(200);
  expect(
    (await kall('/treffgjennomforing/romfordeling/fordel', 'POST')).status,
  ).toBe(200);
  await startMøteplan();
  await opprett(false);
  expect(await navn()).toEqual(['Fjellet', 'Fjorden', null, null, null, null]);
});

test('romnavn avvises når rom mangler eller navnene er ugyldige', async () => {
  // Ingen har møtt, så rommene finnes ikke.
  lagre({ oppmøte: [], rom: [], antallRom: 0 });
  expect((await lagreRomnavn(['Fjorden'])).status).toBe(400);

  treffgjennomføringStore.clear();
  const før = await startMøteplan();
  for (const ugyldig of [
    ['Fjorden', null, null, null],
    ['Fjorden', null, null, null, null, null],
    ['Fjorden', 'FJORDEN', null, null, null],
    ['Rom 2', null, null, null, null],
  ]) {
    expect((await lagreRomnavn(ugyldig)).status).toBe(400);
  }
  expect((await hent()).rom).toEqual(før.rom);
});
