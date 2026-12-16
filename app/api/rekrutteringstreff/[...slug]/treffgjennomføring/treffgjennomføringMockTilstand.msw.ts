/**
 * Felles tilstand for treffgjennomføringen i mocken. GET og alle mutasjoner,
 * også sletting og oppretting av arbeidsgivere, henter tilstanden herfra. Slik
 * bygges startdataene bare én gang per treff, og en GET etter en mutasjon
 * fordeler ikke jobbsøkerne på nytt.
 *
 * Ligger i egen fil fordi arbeidsgiver-mocken og treffgjennomføring-mocken
 * begge trenger den, og treffgjennomføring-mocken allerede importerer
 * arbeidsgiver-mocken.
 */
import { rekrutteringstreffMock } from '@/app/api/rekrutteringstreff/[...slug]/rekrutteringstreffMock';
import { startRomfordeling } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockDomene.msw';
import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import {
  lagWorkOpFerdigTreffgjennomføring,
  WORKOP_FERDIG_TREFF_ID,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/workOpFerdigMock.msw';
import { treffgjennomføringStore } from '@/app/api/rekrutteringstreff/mswState';
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';

const WORKOP_TREFF_ID = 'workop';
const STANDARD_STARTTIDSPUNKT = '10:00';
const STANDARD_VARIGHET_MINUTTER = 10;
const ANTALL_FREMMØTTE = 20;

export const erWorkOp = (rekrutteringstreffId: string) =>
  rekrutteringstreffMock(rekrutteringstreffId).kategori ===
  RekrutteringstreffKategori.WORKOP;

const lagFremmøttePersonTreffIder = () =>
  Array.from(
    { length: ANTALL_FREMMØTTE },
    (_, indeks) => `mock-js-${String(indeks + 1).padStart(3, '0')}`,
  );

const lagTreffgjennomføringStartdata = (
  rekrutteringstreffId: string,
  arbeidsgiverTreffIder: string[],
): TreffgjennomføringDTO => {
  if (rekrutteringstreffId === WORKOP_FERDIG_TREFF_ID) {
    return lagWorkOpFerdigTreffgjennomføring(arbeidsgiverTreffIder);
  }
  const fremmøtte =
    rekrutteringstreffId === WORKOP_TREFF_ID
      ? lagFremmøttePersonTreffIder()
      : [];
  const antallRom = Math.max(arbeidsgiverTreffIder.length, 1);
  // De fremmøtte er registrert på et WorkOp-treff med arbeidsgivere, så de har allerede rom.
  const romfordeling =
    erWorkOp(rekrutteringstreffId) &&
    fremmøtte.length > 0 &&
    arbeidsgiverTreffIder.length > 0
      ? startRomfordeling(fremmøtte, antallRom, arbeidsgiverTreffIder)
      : { rom: [], arbeidsgiverRekkefølge: [] };

  return {
    rekrutteringstreffId,
    gjeldendeSteg: 'OPPMØTE',
    antallRom,
    starttidspunkt: STANDARD_STARTTIDSPUNKT,
    varighetPerMøteMinutter: STANDARD_VARIGHET_MINUTTER,
    oppmøte: fremmøtte,
    deltakernummer: fremmøtte.map((personTreffId, indeks) => ({
      personTreffId,
      deltakernummer: indeks + 1,
    })),
    ...romfordeling,
    interesser: [],
    intervjufordelinger: [],
    vurderinger: [],
  };
};

/**
 * Lagret tilstand for treffet. Finnes den ikke, bygges startdata ut fra
 * arbeidsgiverne treffet har nå, og lagres før de returneres.
 */
export const hentEllerOpprettTreffgjennomføring = (
  scopeKey: string,
  rekrutteringstreffId: string,
  arbeidsgiverTreffIder: string[],
): TreffgjennomføringDTO => {
  const lagret = treffgjennomføringStore.get(scopeKey);
  if (lagret) return lagret;
  const startdata = lagTreffgjennomføringStartdata(
    rekrutteringstreffId,
    arbeidsgiverTreffIder,
  );
  treffgjennomføringStore.set(scopeKey, startdata);
  return startdata;
};
