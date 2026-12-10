import {
  ArbeidsgiversBehovMock,
  arbeidsgivereMock,
  workOpArbeidsgivere,
} from './arbeidsgivereMock';
import type { ArbeidsgiverDTO, ArbeidsgivereDTO } from './useArbeidsgivere';
import type {
  ArbeidsgiversBehovDTO,
  ArbeidsgiverMedBehovDTO,
  LeggTilArbeidsgiverMedBehovDTO,
} from './useArbeidsgivereMedBehov';
import { harRegistreringer } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
import {
  fjernRomVedSletting,
  lagRegistreringshint,
  oppdaterRomEtterOppmøte,
  sorterEtterDeltakernummer,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockDomene.msw';
import { hentEllerOpprettTreffgjennomføring } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockTilstand.msw';
import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { harVurderingsinnhold } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/vurdering';
import { byggMswScopeKey } from '@/app/api/rekrutteringstreff/mswScope';
import {
  ArbeidsgiversBehovStore,
  arbeidsgiverStore,
  erNyopprettetUtkast,
  treffgjennomføringStore,
} from '@/app/api/rekrutteringstreff/mswState';

const arbeidsgiverTreffIder = (arbeidsgivere: ArbeidsgivereDTO): string[] =>
  arbeidsgivere
    .map((arbeidsgiver) => arbeidsgiver.arbeidsgiverTreffId)
    .filter((id): id is string => Boolean(id));

/**
 * Samme tilstand som GET for treffgjennomføringen bruker. Bygges ut fra
 * arbeidsgiverne før endringen, slik backend har dem.
 */
const hentGjennomføring = (
  scopeKey: string,
  treffId: string,
  arbeidsgivere: ArbeidsgivereDTO,
) =>
  hentEllerOpprettTreffgjennomføring(
    scopeKey,
    treffId,
    arbeidsgiverTreffIder(arbeidsgivere),
  );

export const mockHentArbeidsgivereForTreff = (
  request: Request,
  treffId: string,
): ArbeidsgivereDTO => {
  const scopeKey = byggMswScopeKey(request, treffId);
  const stored = arbeidsgiverStore.get(scopeKey);
  if (stored !== undefined) return stored;
  if (erNyopprettetUtkast(treffId)) return [];
  if (treffId === 'workop') return workOpArbeidsgivere();
  return arbeidsgivereMock();
};

export const mockHentBehovForArbeidsgiver = (
  request: Request,
  arbeidsgiverTreffId: string,
): ArbeidsgiversBehovDTO | null =>
  ArbeidsgiversBehovStore.get(byggMswScopeKey(request, arbeidsgiverTreffId)) ??
  ArbeidsgiversBehovMock(arbeidsgiverTreffId) ??
  null;

export const mockOpprettArbeidsgiver = (
  request: Request,
  treffId: string,
  body: {
    organisasjonsnummer?: string;
    navn?: string;
    gateadresse?: string | null;
    postnummer?: string | null;
    poststed?: string | null;
  },
): ArbeidsgiverDTO & { arbeidsgiverTreffId: string } => {
  const scopeKey = byggMswScopeKey(request, treffId);
  const arbeidsgiverTreffId = crypto.randomUUID();
  const nyArbeidsgiver = {
    arbeidsgiverTreffId,
    organisasjonsnummer: body.organisasjonsnummer ?? 'TEST-ORG-NY',
    navn: body.navn ?? 'Fiktiv testbedrift',
    status: 'AKTIV',
    gateadresse: body.gateadresse ?? null,
    postnummer: body.postnummer ?? null,
    poststed: body.poststed ?? null,
  } satisfies ArbeidsgiverDTO;
  const eksisterende = mockHentArbeidsgivereForTreff(request, treffId);
  const gjennomføring = hentGjennomføring(scopeKey, treffId, eksisterende);
  arbeidsgiverStore.set(scopeKey, [...eksisterende, nyArbeidsgiver]);
  leggTilIMøteplan(
    scopeKey,
    gjennomføring,
    arbeidsgiverTreffId,
    eksisterende.length + 1,
  );
  return nyArbeidsgiver;
};

const leggTilIMøteplan = (
  scopeKey: string,
  gjennomføring: TreffgjennomføringDTO,
  arbeidsgiverTreffId: string,
  antallArbeidsgivere: number,
) => {
  const antallRom = Math.max(antallArbeidsgivere, 1);
  if (gjennomføring.rom.length === 0) {
    treffgjennomføringStore.set(scopeKey, { ...gjennomføring, antallRom });
    return;
  }

  const eksisterendeRom = oppdaterRomEtterOppmøte(
    gjennomføring.rom,
    gjennomføring.oppmøte,
  );
  const brukteRom = new Set(
    gjennomføring.arbeidsgiverRekkefølge.map((rad) => rad.førsteRomnummer),
  );
  let førsteRomnummer = 1;
  while (brukteRom.has(førsteRomnummer)) førsteRomnummer++;

  treffgjennomføringStore.set(scopeKey, {
    ...gjennomføring,
    antallRom,
    rom: Array.from(
      { length: antallRom },
      (_, indeks) =>
        eksisterendeRom.find((rom) => rom.romnummer === indeks + 1) ?? {
          romnummer: indeks + 1,
          jobbsøkere: [],
        },
    ),
    arbeidsgiverRekkefølge: [
      ...gjennomføring.arbeidsgiverRekkefølge,
      { arbeidsgiverTreffId, førsteRomnummer },
    ],
  });
};

type SlettArbeidsgiverResultat =
  | { status: 204 }
  | { status: 404; feil: string }
  | {
      status: 409;
      tittel: 'SisteArbeidsgiverKanIkkeSlettesException';
      feil: string;
    }
  | {
      status: 409;
      tittel: 'ArbeidsgiverKanIkkeSlettesException';
      feil: string;
      hint: string;
      personerIRom: number;
      interesser: number;
      intervjufordelinger: number;
      vurderinger: number;
    };

export const mockSlettArbeidsgiver = (
  request: Request,
  treffId: string,
  arbeidsgiverId: string,
): SlettArbeidsgiverResultat => {
  const eksisterende = mockHentArbeidsgivereForTreff(request, treffId);
  if (!eksisterende.some((a) => a.arbeidsgiverTreffId === arbeidsgiverId)) {
    return { status: 404, feil: 'Arbeidsgiveren finnes ikke på treffet.' };
  }

  // Backend sjekker dette før registreringene, og sender ingen antall.
  if (eksisterende.length <= 1) {
    return {
      status: 409,
      tittel: 'SisteArbeidsgiverKanIkkeSlettesException',
      feil: 'Treffet må alltid ha en arbeidsgiver som deltar. Legg til en ny arbeidsgiver først.',
    };
  }

  const scopeKey = byggMswScopeKey(request, treffId);
  const gjennomføring = hentGjennomføring(scopeKey, treffId, eksisterende);
  const gjenstående = eksisterende.filter(
    (a) => a.arbeidsgiverTreffId !== arbeidsgiverId,
  );
  const rom = oppdaterRomEtterOppmøte(gjennomføring.rom, gjennomføring.oppmøte);
  const romnummer = gjennomføring.arbeidsgiverRekkefølge.find(
    (rad) => rad.arbeidsgiverTreffId === arbeidsgiverId,
  )?.førsteRomnummer;
  // Før møteoppsettet er lagret, fordeles personene i rommet på de andre
  // rommene. Etterpå må de flyttes manuelt først.
  const møteoppsettLagret = gjennomføring.gjeldendeSteg !== 'OPPMØTE';
  const personerIRom = møteoppsettLagret
    ? (rom.find((rad) => rad.romnummer === romnummer)?.jobbsøkere.length ?? 0)
    : 0;
  const interesser = gjennomføring.interesser.filter(
    (rad) => rad.arbeidsgiverTreffId === arbeidsgiverId,
  ).length;
  // Backend lagrer én rad per jobbsøker og arbeidsgiver, både for inkluderte
  // og ekskluderte, og teller radene.
  const intervjufordelinger = new Set(
    gjennomføring.intervjufordelinger
      .filter((rad) => rad.arbeidsgiverTreffId === arbeidsgiverId)
      .flatMap((rad) => [
        ...rad.inkludertePersonTreffIder,
        ...rad.ekskludertePersonTreffIder,
      ]),
  ).size;
  const vurderinger = gjennomføring.vurderinger.filter(
    (rad) =>
      rad.arbeidsgiverTreffId === arbeidsgiverId && harVurderingsinnhold(rad),
  ).length;

  const registreringer = { interesser, intervjufordelinger, vurderinger };
  if (personerIRom > 0 || harRegistreringer(registreringer)) {
    return {
      status: 409,
      tittel: 'ArbeidsgiverKanIkkeSlettesException',
      feil: 'Arbeidsgiveren har registreringer i treffgjennomføringen og kan derfor ikke slettes.',
      hint: lagRegistreringshint(registreringer, personerIRom),
      personerIRom,
      ...registreringer,
    };
  }

  const gjenståendeRom =
    romnummer === undefined
      ? rom
      : rom.length > 0
        ? // Backend går gjennom personene etter deltakernummer. Den lagrede
          // rekkefølgen kan avvike etter en tidligere sletting.
          fjernRomVedSletting(
            rom.map((rad) => ({
              ...rad,
              jobbsøkere: sorterEtterDeltakernummer(
                rad.jobbsøkere,
                gjennomføring.deltakernummer,
              ),
            })),
            romnummer,
          )
        : [];
  treffgjennomføringStore.set(scopeKey, {
    ...gjennomføring,
    antallRom: Math.max(gjenstående.length, 1),
    rom: gjenståendeRom,
    arbeidsgiverRekkefølge: gjennomføring.arbeidsgiverRekkefølge
      .filter((rad) => rad.arbeidsgiverTreffId !== arbeidsgiverId)
      .map((rad) => ({
        ...rad,
        førsteRomnummer:
          romnummer !== undefined && rad.førsteRomnummer > romnummer
            ? rad.førsteRomnummer - 1
            : rad.førsteRomnummer,
      })),
    intervjufordelinger: gjennomføring.intervjufordelinger.filter(
      (rad) => rad.arbeidsgiverTreffId !== arbeidsgiverId,
    ),
    vurderinger: gjennomføring.vurderinger.filter(
      (rad) => rad.arbeidsgiverTreffId !== arbeidsgiverId,
    ),
  });
  arbeidsgiverStore.set(scopeKey, gjenstående);
  return { status: 204 };
};

export const mockByggArbeidsgivereMedBehovListe = (
  request: Request,
  treffId: string,
): ArbeidsgiverMedBehovDTO[] => {
  const arbeidsgivere = mockHentArbeidsgivereForTreff(request, treffId);
  return arbeidsgivere
    .filter((a) => !!a.arbeidsgiverTreffId)
    .map((a) => ({
      arbeidsgiverTreffId: a.arbeidsgiverTreffId as string,
      organisasjonsnummer: a.organisasjonsnummer,
      navn: a.navn,
      behov: mockHentBehovForArbeidsgiver(
        request,
        a.arbeidsgiverTreffId as string,
      ),
    }));
};

export const mockOpprettArbeidsgiverMedBehov = (
  request: Request,
  treffId: string,
  body: LeggTilArbeidsgiverMedBehovDTO,
): ArbeidsgiverMedBehovDTO => {
  const nyArbeidsgiver = mockOpprettArbeidsgiver(request, treffId, body);
  const arbeidsgiverTreffId = nyArbeidsgiver.arbeidsgiverTreffId;
  ArbeidsgiversBehovStore.set(
    byggMswScopeKey(request, arbeidsgiverTreffId),
    body.behov,
  );
  return {
    arbeidsgiverTreffId,
    organisasjonsnummer: body.organisasjonsnummer,
    navn: body.navn,
    behov: body.behov,
  };
};

export const mockOppdaterBehovForArbeidsgiver = (
  request: Request,
  treffId: string,
  arbeidsgiverTreffId: string,
  behov: ArbeidsgiversBehovDTO,
): ArbeidsgiverMedBehovDTO | null => {
  const arbeidsgiver = mockHentArbeidsgivereForTreff(request, treffId).find(
    (a) => a.arbeidsgiverTreffId === arbeidsgiverTreffId,
  );
  if (!arbeidsgiver) return null;
  ArbeidsgiversBehovStore.set(
    byggMswScopeKey(request, arbeidsgiverTreffId),
    behov,
  );
  return {
    arbeidsgiverTreffId,
    organisasjonsnummer: arbeidsgiver.organisasjonsnummer,
    navn: arbeidsgiver.navn,
    behov,
  };
};
