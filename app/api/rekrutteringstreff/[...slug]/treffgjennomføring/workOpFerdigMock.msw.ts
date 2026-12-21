import {
  fordelJobbsøkerePåRom,
  lagArbeidsgiverRotasjon,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockDomene.msw';
import type {
  InteresseDTO,
  TreffgjennomføringDTO,
  VurderingDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';

/**
 * WorkOp-treff der alle intervjuene er ferdige og treffgjennomføringen står på
 * oppsummeringen. Dataene dekker alle tilfellene i oppsummeringen per
 * jobbsøker. Personene er de syntetiske standardjobbsøkerne (`mock-js-NNN`).
 */
export const WORKOP_FERDIG_TREFF_ID = 'workop-ferdig';

const ag = (nummer: number) => `workop-arbeidsgiver-test-${nummer}`;
const js = (nummer: number) => `mock-js-${String(nummer).padStart(3, '0')}`;

// Kristine (009) og Kari (017) har fått jobb og regnes alltid som fremmøtte.
// Martin (012), Ola (023) og Maja (028) har svart ja, men møtte ikke.
const OPPMØTE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 17].map(js);

type Fordeling = { inkludert: number[]; overSperrelinjen?: number[] };

const FORDELING: Record<number, Fordeling> = {
  1: { inkludert: [1, 2], overSperrelinjen: [3, 6] },
  2: { inkludert: [1, 3, 8] },
  3: { inkludert: [2, 4, 6] },
  4: { inkludert: [4, 5, 17] },
  5: { inkludert: [5, 9] },
};

const vurdering = (
  person: number,
  arbeidsgiver: number,
  innhold: Partial<VurderingDTO>,
): VurderingDTO => ({
  personTreffId: js(person),
  arbeidsgiverTreffId: ag(arbeidsgiver),
  vurderingsstatus: null,
  vurderingsnotat: [],
  avtaltIntervju: false,
  avtaltIntervjuDato: null,
  jobbtilbud: false,
  ...innhold,
});

const VURDERINGER: VurderingDTO[] = [
  vurdering(1, 1, {
    vurderingsstatus: 'AKTUELL',
    vurderingsnotat: ['AG_GODT_INNTRYKK', 'JS_POSITIV'],
    avtaltIntervju: true,
    avtaltIntervjuDato: '2026-12-15',
    jobbtilbud: true,
  }),
  vurdering(1, 2, {
    vurderingsstatus: 'KANSKJE',
    vurderingsnotat: ['JS_VIL_TENKE'],
  }),
  vurdering(2, 1, {
    vurderingsstatus: 'KANSKJE',
    vurderingsnotat: ['AG_AVVENTER_ANNEN_STILLING'],
    avtaltIntervju: true,
    avtaltIntervjuDato: '2026-12-17',
  }),
  vurdering(2, 3, {
    vurderingsstatus: 'IKKE_AKTUELL',
    vurderingsnotat: ['AG_MANGLER_KOMPETANSE'],
  }),
  vurdering(3, 2, {
    vurderingsstatus: 'AKTUELL',
    vurderingsnotat: ['JS_ARBEIDSTID'],
  }),
  vurdering(4, 4, {
    vurderingsstatus: 'IKKE_AKTUELL',
    vurderingsnotat: ['AG_IKKE_RIKTIG_MATCH', 'JS_REISEVEI'],
  }),
  vurdering(5, 5, {
    vurderingsstatus: 'AKTUELL',
    vurderingsnotat: ['AG_VIL_INVITERE_TIL_BESØK'],
  }),
  vurdering(8, 2, {
    vurderingsstatus: 'KANSKJE',
    vurderingsnotat: ['JS_ØNSKER_MER_INFO'],
  }),
  vurdering(9, 5, {
    vurderingsstatus: 'AKTUELL',
    avtaltIntervju: true,
    jobbtilbud: true,
  }),
  vurdering(17, 4, {
    vurderingsstatus: 'IKKE_AKTUELL',
    vurderingsnotat: ['AG_ANDRE_PASSET_BEDRE'],
  }),
];

export const lagWorkOpFerdigTreffgjennomføring = (
  arbeidsgiverTreffIder: string[],
): TreffgjennomføringDTO => {
  const fordelinger = Object.entries(FORDELING);
  const interesser: InteresseDTO[] = fordelinger.flatMap(
    ([arbeidsgiver, { inkludert, overSperrelinjen = [] }]) =>
      [...inkludert, ...overSperrelinjen].map((person) => ({
        personTreffId: js(person),
        arbeidsgiverTreffId: ag(Number(arbeidsgiver)),
      })),
  );

  return {
    rekrutteringstreffId: WORKOP_FERDIG_TREFF_ID,
    gjeldendeSteg: 'OPPSUMMERING',
    antallRom: arbeidsgiverTreffIder.length,
    starttidspunkt: '10:00',
    varighetPerMøteMinutter: 10,
    oppmøte: OPPMØTE,
    deltakernummer: OPPMØTE.map((personTreffId, indeks) => ({
      personTreffId,
      deltakernummer: indeks + 1,
    })),
    rom: fordelJobbsøkerePåRom(OPPMØTE, arbeidsgiverTreffIder.length),
    arbeidsgiverRekkefølge: lagArbeidsgiverRotasjon(arbeidsgiverTreffIder),
    interesser,
    intervjufordelinger: fordelinger.map(
      ([arbeidsgiver, { inkludert, overSperrelinjen = [] }]) => ({
        arbeidsgiverTreffId: ag(Number(arbeidsgiver)),
        inkludertePersonTreffIder: inkludert.map(js),
        ekskludertePersonTreffIder: overSperrelinjen.map(js),
      }),
    ),
    vurderinger: VURDERINGER,
  };
};
