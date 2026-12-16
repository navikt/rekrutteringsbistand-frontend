import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { harVurderingsinnhold } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/vurdering';
import {
  formaterDeltakernavn,
  lagDeltakernummeroppslag,
  sammenlignDeltakernummer,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';
import type { Hovedstatus } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummering';
import {
  type Notatpart,
  notaterForRad,
  notattekst,
  PARTSREKKEFØLGE,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/notatvalg';
import type {
  VurderingerForArbeidsgiver,
  VurderingsradData,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/vurderingsoversikt';
import { JobbsøkerStatus } from '@/app/rekrutteringstreff/_types/constants';

export interface Notatgruppe {
  part: Notatpart;
  tekster: string[];
}

export interface Arbeidsgiverregistrering {
  arbeidsgiverTreffId: string;
  arbeidsgivernavn: string;
  status: Hovedstatus;
  avtaltIntervju: boolean;
  avtaltIntervjuDato: string | null;
  jobbtilbud: boolean;
  /** null når formidlingene ikke kunne hentes. */
  formidlet: boolean | null;
  notater: Notatgruppe[];
}

/** Interesse eller intervju uten vurdering. Telles ikke i summen. */
export type Uvurdertstatus =
  'MØTTE_IKKE_VURDERT' | 'ØNSKET_FIKK_IKKE_INTERVJU' | 'ØNSKET_IKKE_VURDERT';

export interface UvurdertInteresse {
  arbeidsgiverTreffId: string;
  arbeidsgivernavn: string;
  status: Uvurdertstatus;
}

export interface Vurderingssum {
  aktuell: number;
  kanskje: number;
  ikkeAktuell: number;
  avtaltIntervju: number;
  /** Antall arbeidsgivere jobbsøkeren er formidlet til. */
  formidlet: number;
}

export interface Personlinje {
  personTreffId: string;
  navn: string;
  deltakernummer: number | undefined;
}

/** «12. Ola Nordmann», eller bare navnet når deltakernummeret mangler. */
export const formaterPersonlinje = ({ navn, deltakernummer }: Personlinje) =>
  deltakernummer === undefined ? navn : `${deltakernummer}. ${navn}`;

export interface Jobbsøkeroppsummering extends Personlinje {
  sum: Vurderingssum;
  /** Arbeidsgivere med vurdering eller formidling. */
  registreringer: Arbeidsgiverregistrering[];
  /** Arbeidsgivere med bare interesse eller intervju, uten vurdering. Vises etter registreringene. */
  interesserUtenVurdering: UvurdertInteresse[];
}

export interface OppsummeringPerJobbsøker {
  jobbsøkere: Jobbsøkeroppsummering[];
  påmeldtUtenOppmøte: Personlinje[];
}

interface Grunnlag {
  registreringer: VurderingerForArbeidsgiver[];
  treffgjennomføring: Pick<
    TreffgjennomføringDTO,
    'deltakernummer' | 'intervjufordelinger'
  >;
  /** Jobbsøkerne som møtte opp. */
  fremmøtte: JobbsøkerDTO[];
  /** Jobbsøkere som ikke er registrert som fremmøtt. Bare de som har svart ja, tas med. */
  ikkeFremmøtte: JobbsøkerDTO[];
}

const tilPersonlinje = (
  jobbsøker: JobbsøkerDTO,
  deltakernummer: Map<string, number>,
): Personlinje => ({
  personTreffId: jobbsøker.personTreffId,
  navn: formaterDeltakernavn(
    jobbsøker.fornavn,
    jobbsøker.etternavn,
    'Navn mangler',
  ),
  deltakernummer: deltakernummer.get(jobbsøker.personTreffId),
});

const lagNotatgrupper = (notater: string[]): Notatgruppe[] =>
  PARTSREKKEFØLGE.flatMap((part) => {
    const tekster = notaterForRad(notater, part).map(notattekst);
    return tekster.length > 0 ? [{ part, tekster }] : [];
  });

const lagSum = (registreringer: Arbeidsgiverregistrering[]): Vurderingssum => {
  const antall = (status: Hovedstatus) =>
    registreringer.filter((registrering) => registrering.status === status)
      .length;
  return {
    aktuell: antall('AKTUELL'),
    kanskje: antall('KANSKJE'),
    ikkeAktuell: antall('IKKE_AKTUELL'),
    avtaltIntervju: registreringer.filter(
      (registrering) => registrering.avtaltIntervju,
    ).length,
    formidlet: registreringer.filter(
      (registrering) => registrering.formidlet === true,
    ).length,
  };
};

/** 0 for 2. intervju, 1 for minst én aktuell, 2 for resten. */
const prioritet = ({ sum }: Jobbsøkeroppsummering) => {
  if (sum.avtaltIntervju > 0) return 0;
  if (sum.aktuell > 0) return 1;
  return 2;
};

const sammenlignJobbsøkere = (
  en: Jobbsøkeroppsummering,
  annen: Jobbsøkeroppsummering,
) =>
  prioritet(en) - prioritet(annen) ||
  sammenlignDeltakernummer(en.deltakernummer, annen.deltakernummer) ||
  en.navn.localeCompare(annen.navn, 'nb');

const erUtenVurdering = (rad: VurderingsradData) =>
  !harVurderingsinnhold(rad.vurdering) && !rad.formidlet;

/**
 * På treff med intervjufordeling (WorkOp) skilles det mellom dem som fikk
 * intervju og dem som havnet over sperrelinjen. Uten intervjufordeling vet vi
 * bare at jobbsøkeren ønsket å møte arbeidsgiveren.
 */
const uvurdertstatus = (
  rad: VurderingsradData,
  harIntervjufordeling: boolean,
): Uvurdertstatus => {
  if (rad.sattOppTilIntervju) return 'MØTTE_IKKE_VURDERT';
  return harIntervjufordeling
    ? 'ØNSKET_FIKK_IKKE_INTERVJU'
    : 'ØNSKET_IKKE_VURDERT';
};

interface Registreringer {
  registreringer: Arbeidsgiverregistrering[];
  interesserUtenVurdering: UvurdertInteresse[];
}

const grupperPerJobbsøker = (
  registreringer: VurderingerForArbeidsgiver[],
  harIntervjufordeling: boolean,
) => {
  const perJobbsøker = new Map<string, Registreringer>();
  for (const { arbeidsgiver, rader } of registreringer) {
    for (const rad of rader) {
      const personTreffId = rad.jobbsøker.personTreffId;
      const gruppe = perJobbsøker.get(personTreffId) ?? {
        registreringer: [],
        interesserUtenVurdering: [],
      };
      perJobbsøker.set(personTreffId, gruppe);
      if (erUtenVurdering(rad)) {
        gruppe.interesserUtenVurdering.push({
          arbeidsgiverTreffId: arbeidsgiver.arbeidsgiverTreffId,
          arbeidsgivernavn: arbeidsgiver.navn,
          status: uvurdertstatus(rad, harIntervjufordeling),
        });
        continue;
      }
      gruppe.registreringer.push({
        arbeidsgiverTreffId: arbeidsgiver.arbeidsgiverTreffId,
        arbeidsgivernavn: arbeidsgiver.navn,
        status: rad.vurdering.vurderingsstatus ?? 'IKKE_VURDERT',
        avtaltIntervju: rad.vurdering.avtaltIntervju,
        avtaltIntervjuDato: rad.vurdering.avtaltIntervju
          ? rad.vurdering.avtaltIntervjuDato
          : null,
        jobbtilbud: rad.vurdering.jobbtilbud,
        formidlet: rad.formidlet,
        notater: lagNotatgrupper(rad.vurdering.vurderingsnotat),
      });
    }
  }
  return perJobbsøker;
};

/**
 * Lager tabellen «Per jobbsøker» og utskriften for hver enkelt. Hver fremmøtt jobbsøker får
 * arbeidsgiverne hen er vurdert eller formidlet hos, og deretter arbeidsgiverne
 * hen bare ønsket å møte eller hadde intervju med uten vurdering. Jobbsøkere med 2. intervju kommer
 * først, så de som er aktuelle hos minst én arbeidsgiver, så resten. Til slutt
 * kommer de som svarte ja, men ikke møtte.
 */
export const lagOppsummeringPerJobbsøker = ({
  registreringer,
  treffgjennomføring,
  fremmøtte,
  ikkeFremmøtte,
}: Grunnlag): OppsummeringPerJobbsøker => {
  const deltakernummer = lagDeltakernummeroppslag(treffgjennomføring);
  const registreringerPerJobbsøker = grupperPerJobbsøker(
    registreringer,
    treffgjennomføring.intervjufordelinger.length > 0,
  );
  const fremmøtteIder = new Set(
    fremmøtte.map((jobbsøker) => jobbsøker.personTreffId),
  );

  const jobbsøkere = fremmøtte
    .map((jobbsøker): Jobbsøkeroppsummering => {
      const {
        registreringer: registreringerForJobbsøker = [],
        interesserUtenVurdering = [],
      } = registreringerPerJobbsøker.get(jobbsøker.personTreffId) ?? {};
      return {
        ...tilPersonlinje(jobbsøker, deltakernummer),
        sum: lagSum(registreringerForJobbsøker),
        registreringer: registreringerForJobbsøker,
        interesserUtenVurdering,
      };
    })
    .sort(sammenlignJobbsøkere);

  const påmeldtUtenOppmøte = ikkeFremmøtte
    .filter(
      (jobbsøker) =>
        jobbsøker.status === JobbsøkerStatus.SVART_JA &&
        !fremmøtteIder.has(jobbsøker.personTreffId),
    )
    .map((jobbsøker) => tilPersonlinje(jobbsøker, deltakernummer));

  return { jobbsøkere, påmeldtUtenOppmøte };
};
