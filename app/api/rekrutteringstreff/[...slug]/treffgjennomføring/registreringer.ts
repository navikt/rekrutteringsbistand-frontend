import type { TreffgjennomføringDTO } from './treffgjennomføringSchema';
import { harVurderingsinnhold } from './vurdering';

export interface Treffgjennomføringsregistreringer {
  interesser: number;
  intervjufordelinger: number;
  vurderinger: number;
}

export const tellRegistreringer = (
  treffgjennomføring: TreffgjennomføringDTO | undefined,
  personTreffId: string,
): Treffgjennomføringsregistreringer => {
  if (!treffgjennomføring) {
    return { interesser: 0, intervjufordelinger: 0, vurderinger: 0 };
  }

  const interesser = treffgjennomføring.interesser.filter(
    (interesse) => interesse.personTreffId === personTreffId,
  ).length;

  const intervjufordelinger = treffgjennomføring.intervjufordelinger.filter(
    (fordeling) =>
      fordeling.inkludertePersonTreffIder.includes(personTreffId) ||
      fordeling.ekskludertePersonTreffIder.includes(personTreffId),
  ).length;

  const vurderinger = treffgjennomføring.vurderinger.filter(
    (vurdering) =>
      vurdering.personTreffId === personTreffId &&
      harVurderingsinnhold(vurdering),
  ).length;

  return { interesser, intervjufordelinger, vurderinger };
};

/**
 * Teller registreringene til én arbeidsgiver slik backend gjør før sletting
 * (`RegistreringerRepository.hentForArbeidsgiver`). Backend lagrer én
 * intervjufordeling per jobbsøker, både inkluderte og ekskluderte, så de
 * telles per unike jobbsøker.
 */
export const tellRegistreringerForArbeidsgiver = (
  treffgjennomføring: TreffgjennomføringDTO,
  arbeidsgiverTreffId: string,
): Treffgjennomføringsregistreringer => ({
  interesser: treffgjennomføring.interesser.filter(
    (rad) => rad.arbeidsgiverTreffId === arbeidsgiverTreffId,
  ).length,
  intervjufordelinger: new Set(
    treffgjennomføring.intervjufordelinger
      .filter((rad) => rad.arbeidsgiverTreffId === arbeidsgiverTreffId)
      .flatMap((rad) => [
        ...rad.inkludertePersonTreffIder,
        ...rad.ekskludertePersonTreffIder,
      ]),
  ).size,
  vurderinger: treffgjennomføring.vurderinger.filter(
    (rad) =>
      rad.arbeidsgiverTreffId === arbeidsgiverTreffId &&
      harVurderingsinnhold(rad),
  ).length,
});

export const harRegistreringer = (
  registreringer: Treffgjennomføringsregistreringer,
): boolean =>
  registreringer.interesser +
    registreringer.intervjufordelinger +
    registreringer.vurderinger >
  0;
