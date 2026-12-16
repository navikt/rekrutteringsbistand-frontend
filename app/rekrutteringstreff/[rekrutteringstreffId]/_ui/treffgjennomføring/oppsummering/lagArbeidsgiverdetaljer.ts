import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { lagDeltakernummeroppslag } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';
import {
  type Arbeidsgiverregistrering,
  erUtenVurdering,
  lagSum,
  type Personlinje,
  sammenlignJobbsøkere,
  tilPersonlinje,
  tilRegistrering,
  uvurdertstatus,
  type Uvurdertstatus,
  type Vurderingssum,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummeringPerJobbsøker';
import type { VurderingerForArbeidsgiver } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/vurderingsoversikt';

export interface Jobbsøkerregistrering extends Personlinje {
  registrering: Arbeidsgiverregistrering;
}

export interface JobbsøkerUtenVurdering extends Personlinje {
  status: Uvurdertstatus;
}

export interface Arbeidsgiverdetaljer {
  arbeidsgiverTreffId: string;
  navn: string;
  sum: Vurderingssum;
  /** Jobbsøkere med vurdering eller formidling hos arbeidsgiveren. */
  registreringer: Jobbsøkerregistrering[];
  /** Jobbsøkere med bare interesse eller intervju, uten vurdering. Vises etter registreringene. */
  interesserUtenVurdering: JobbsøkerUtenVurdering[];
}

interface Grunnlag {
  registreringer: VurderingerForArbeidsgiver[];
  treffgjennomføring: Pick<
    TreffgjennomføringDTO,
    'deltakernummer' | 'intervjufordelinger'
  >;
}

/**
 * Lager oppsummeringen for hver arbeidsgiver: jobbsøkerne arbeidsgiveren har
 * vurdert eller fått formidlet, og deretter jobbsøkerne som bare ønsket å
 * møte arbeidsgiveren eller hadde intervju uten vurdering. Jobbsøkerne
 * sorteres på navn, som i oppsummeringen per jobbsøker.
 */
export const lagArbeidsgiverdetaljer = ({
  registreringer,
  treffgjennomføring,
}: Grunnlag): Arbeidsgiverdetaljer[] => {
  const deltakernummer = lagDeltakernummeroppslag(treffgjennomføring);
  const harIntervjufordeling =
    treffgjennomføring.intervjufordelinger.length > 0;
  const person = (jobbsøker: JobbsøkerDTO) =>
    tilPersonlinje(jobbsøker, deltakernummer);

  return registreringer.map(({ arbeidsgiver, rader }) => {
    const medVurdering = rader.filter((rad) => !erUtenVurdering(rad));
    const utenVurdering = rader.filter(erUtenVurdering);
    const jobbsøkerregistreringer = medVurdering
      .map((rad): Jobbsøkerregistrering => ({
        ...person(rad.jobbsøker),
        registrering: tilRegistrering(arbeidsgiver, rad),
      }))
      .sort(sammenlignJobbsøkere);

    return {
      arbeidsgiverTreffId: arbeidsgiver.arbeidsgiverTreffId,
      navn: arbeidsgiver.navn,
      sum: lagSum(
        jobbsøkerregistreringer.map(({ registrering }) => registrering),
      ),
      registreringer: jobbsøkerregistreringer,
      interesserUtenVurdering: utenVurdering
        .map((rad): JobbsøkerUtenVurdering => ({
          ...person(rad.jobbsøker),
          status: uvurdertstatus(rad, harIntervjufordeling),
        }))
        .sort(sammenlignJobbsøkere),
    };
  });
};
