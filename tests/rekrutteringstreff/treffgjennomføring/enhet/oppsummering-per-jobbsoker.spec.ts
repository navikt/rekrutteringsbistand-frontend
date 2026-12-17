import { lagTreffgjennomføring } from './testdata';
import type { ArbeidsgiverDTO } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivere';
import type { Formidling } from '@/app/api/rekrutteringstreff/[...slug]/formidling/useFormidlinger';
import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import type {
  TreffgjennomføringDTO,
  VurderingDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { lagArbeidsgiverdetaljer } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagArbeidsgiverdetaljer';
import { lagOppsummeringPerJobbsøker } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummeringPerJobbsøker';
import { lagVurderingsoversikt } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/vurderingsoversikt';
import { JobbsøkerStatus } from '@/app/rekrutteringstreff/_types/constants';
import { expect, test } from '@playwright/test';

const lagArbeidsgiver = (
  id: string,
): ArbeidsgiverDTO & { arbeidsgiverTreffId: string } => ({
  arbeidsgiverTreffId: id,
  organisasjonsnummer: `TEST-ORG-${id}`,
  navn: `Testarbeidsgiver ${id}`,
  status: 'AKTIV',
  gateadresse: null,
  postnummer: null,
  poststed: null,
});

const lagJobbsøker = (
  id: string,
  status: JobbsøkerDTO['status'] = JobbsøkerStatus.MØTT_OPP,
  fødselsnummer: string | null = `TEST-FNR-${id}`,
): JobbsøkerDTO => ({
  personTreffId: id,
  fødselsnummer,
  fornavn: 'Test',
  etternavn: id,
  status,
});

const lagVurdering = (
  personTreffId: string,
  arbeidsgiverTreffId: string,
  overstyringer: Partial<VurderingDTO> = {},
): VurderingDTO => ({
  personTreffId,
  arbeidsgiverTreffId,
  vurderingsstatus: null,
  vurderingsnotat: [],
  avtaltIntervju: false,
  avtaltIntervjuDato: null,
  jobbtilbud: false,
  ...overstyringer,
});

const lag = ({
  treffgjennomføring,
  fremmøtte,
  ikkeFremmøtte = [],
  formidlinger = [],
}: {
  treffgjennomføring: TreffgjennomføringDTO;
  fremmøtte: JobbsøkerDTO[];
  ikkeFremmøtte?: JobbsøkerDTO[];
  formidlinger?: Formidling[];
}) =>
  lagOppsummeringPerJobbsøker({
    registreringer: lagVurderingsoversikt({
      treffgjennomføring,
      arbeidsgivere: [lagArbeidsgiver('ag1'), lagArbeidsgiver('ag2')],
      jobbsøkere: fremmøtte,
      formidlinger,
    }),
    treffgjennomføring,
    fremmøtte,
    ikkeFremmøtte,
  });

test.describe('oppsummering per jobbsøker', () => {
  test('sorterer på fornavn, så etternavn, og deretter på deltakernummer ved likt navn', () => {
    const medNavn = (id: string, fornavn: string, etternavn: string) => ({
      ...lagJobbsøker(id),
      fornavn,
      etternavn,
    });
    const fremmøtte = [
      medNavn('ola', 'Ola', 'Aas'),
      medNavn('aase2', 'Åse', 'Berg'),
      medNavn('kari', 'Kari', 'Øvre'),
      medNavn('aase1', 'Åse', 'Berg'),
      medNavn('anne', 'Anne', 'Zahl'),
      medNavn('kari2', 'Kari', 'Aune'),
    ];
    const oppsummering = lag({
      fremmøtte,
      ikkeFremmøtte: [
        medNavn('per', 'Per', 'Nilsen'),
        medNavn('bjorn', 'Bjørn', 'Lie'),
      ].map((j) => ({ ...j, status: JobbsøkerStatus.SVART_JA })),
      treffgjennomføring: lagTreffgjennomføring({
        deltakernummer: [
          { personTreffId: 'aase1', deltakernummer: 1 },
          { personTreffId: 'aase2', deltakernummer: 2 },
        ],
        vurderinger: [
          // 2. intervju og aktuell påvirker ikke rekkefølgen.
          lagVurdering('ola', 'ag1', {
            vurderingsstatus: 'AKTUELL',
            avtaltIntervju: true,
          }),
        ],
      }),
    });

    expect(oppsummering.jobbsøkere.map((j) => j.personTreffId)).toEqual([
      'anne',
      'kari2',
      'kari',
      'ola',
      'aase1',
      'aase2',
    ]);
    expect(oppsummering.påmeldtUtenOppmøte.map((j) => j.personTreffId)).toEqual(
      ['bjorn', 'per'],
    );
  });

  test('tar bare med arbeidsgivere jobbsøkeren er registrert hos, med notater i klartekst og sum', () => {
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('p1'), lagJobbsøker('p2')],
      treffgjennomføring: lagTreffgjennomføring({
        deltakernummer: [
          { personTreffId: 'p1', deltakernummer: 1 },
          { personTreffId: 'p2', deltakernummer: 2 },
        ],
        interesser: [{ personTreffId: 'p2', arbeidsgiverTreffId: 'ag2' }],
        vurderinger: [
          lagVurdering('p1', 'ag1', {
            vurderingsstatus: 'AKTUELL',
            vurderingsnotat: ['JS_REISEVEI', 'AG_GODT_INNTRYKK'],
            avtaltIntervju: true,
            avtaltIntervjuDato: '2027-01-15',
            jobbtilbud: true,
          }),
        ],
      }),
    });

    const [p1, p2] = oppsummering.jobbsøkere;
    expect(p1.registreringer).toEqual([
      {
        arbeidsgiverTreffId: 'ag1',
        arbeidsgivernavn: 'Testarbeidsgiver ag1',
        status: 'AKTUELL',
        avtaltIntervju: true,
        avtaltIntervjuDato: '2027-01-15',
        jobbtilbud: true,
        formidlet: false,
        notater: [
          { part: 'ARBEIDSGIVER', tekster: ['Godt inntrykk'] },
          { part: 'JOBBSØKER', tekster: ['Reisevei'] },
        ],
      },
    ]);
    expect(p1.sum).toEqual({
      aktuell: 1,
      kanskje: 0,
      ikkeAktuell: 0,
      avtaltIntervju: 1,
      formidlet: 0,
    });

    // Interesse uten vurdering vises for seg og teller ikke i summen.
    expect(p2.registreringer).toEqual([]);
    expect(p2.interesserUtenVurdering).toHaveLength(1);
    expect(p2.sum).toEqual({
      aktuell: 0,
      kanskje: 0,
      ikkeAktuell: 0,
      avtaltIntervju: 0,
      formidlet: 0,
    });
  });

  test('teller formidlinger i summen, men ikke sperrede formidlinger', () => {
    const formidling = (
      arbeidsgiverTreffId: string,
      sperret: boolean,
    ): Formidling =>
      ({
        id: `formidling-${arbeidsgiverTreffId}`,
        personTreffId: 'p1',
        arbeidsgiverTreffId,
        sperret,
      }) as Formidling;
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('p1')],
      formidlinger: [formidling('ag1', false), formidling('ag2', true)],
      treffgjennomføring: lagTreffgjennomføring({
        vurderinger: [
          lagVurdering('p1', 'ag1', { vurderingsstatus: 'AKTUELL' }),
          lagVurdering('p1', 'ag2', { vurderingsstatus: 'AKTUELL' }),
        ],
      }),
    });

    expect(oppsummering.jobbsøkere[0].sum).toEqual({
      aktuell: 2,
      kanskje: 0,
      ikkeAktuell: 0,
      avtaltIntervju: 0,
      formidlet: 1,
    });
  });

  test('tar med fremmøtte uten registreringer, med tom registreringsliste', () => {
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('p1')],
      treffgjennomføring: lagTreffgjennomføring(),
    });

    expect(oppsummering.jobbsøkere).toHaveLength(1);
    expect(oppsummering.jobbsøkere[0].registreringer).toEqual([]);
    expect(oppsummering.jobbsøkere[0].interesserUtenVurdering).toEqual([]);
  });

  test('skiller interesse uten vurdering etter om jobbsøkeren fikk intervju på WorkOp', () => {
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('p1')],
      treffgjennomføring: lagTreffgjennomføring({
        interesser: [
          { personTreffId: 'p1', arbeidsgiverTreffId: 'ag1' },
          { personTreffId: 'p1', arbeidsgiverTreffId: 'ag2' },
        ],
        intervjufordelinger: [
          {
            arbeidsgiverTreffId: 'ag1',
            inkludertePersonTreffIder: [],
            ekskludertePersonTreffIder: [],
          },
          {
            arbeidsgiverTreffId: 'ag2',
            inkludertePersonTreffIder: ['p1'],
            ekskludertePersonTreffIder: [],
          },
        ],
      }),
    });

    const [p1] = oppsummering.jobbsøkere;
    expect(p1.registreringer).toEqual([]);
    expect(
      p1.interesserUtenVurdering.map(({ arbeidsgiverTreffId, status }) => [
        arbeidsgiverTreffId,
        status,
      ]),
    ).toEqual([
      ['ag1', 'ØNSKET_FIKK_IKKE_INTERVJU'],
      ['ag2', 'SATT_OPP_IKKE_VURDERT'],
    ]);
  });

  test('viser interesse uten vurdering som «ønsket å møte» på treff uten intervjufordeling', () => {
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('p1')],
      treffgjennomføring: lagTreffgjennomføring({
        interesser: [{ personTreffId: 'p1', arbeidsgiverTreffId: 'ag1' }],
      }),
    });

    expect(oppsummering.jobbsøkere[0].interesserUtenVurdering).toEqual([
      {
        arbeidsgiverTreffId: 'ag1',
        arbeidsgivernavn: 'Testarbeidsgiver ag1',
        status: 'ØNSKET_IKKE_VURDERT',
      },
    ]);
  });

  test('flytter interessen til registreringene så snart den har en vurdering', () => {
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('p1')],
      treffgjennomføring: lagTreffgjennomføring({
        interesser: [{ personTreffId: 'p1', arbeidsgiverTreffId: 'ag1' }],
        vurderinger: [
          lagVurdering('p1', 'ag1', { vurderingsnotat: ['JS_REISEVEI'] }),
        ],
      }),
    });

    const [p1] = oppsummering.jobbsøkere;
    expect(p1.interesserUtenVurdering).toEqual([]);
    expect(p1.registreringer).toEqual([
      expect.objectContaining({
        arbeidsgiverTreffId: 'ag1',
        status: 'IKKE_VURDERT',
      }),
    ]);
  });

  test('lister bare påmeldte som ikke møtte, ikke de som takket nei eller ikke svarte', () => {
    const oppsummering = lag({
      fremmøtte: [lagJobbsøker('møtt')],
      ikkeFremmøtte: [
        lagJobbsøker('påmeldt', JobbsøkerStatus.SVART_JA),
        lagJobbsøker('nei', JobbsøkerStatus.SVART_NEI),
        lagJobbsøker('ikkeSvart', JobbsøkerStatus.INVITERT),
        lagJobbsøker('ikkeInvitert', JobbsøkerStatus.LAGT_TIL),
        lagJobbsøker('usynligPåmeldt', JobbsøkerStatus.SVART_JA, null),
        // Står allerede blant de fremmøtte og skal ikke med to ganger.
        lagJobbsøker('møtt', JobbsøkerStatus.SVART_JA),
      ],
      treffgjennomføring: lagTreffgjennomføring({
        deltakernummer: [{ personTreffId: 'påmeldt', deltakernummer: 7 }],
      }),
    });

    expect(oppsummering.påmeldtUtenOppmøte).toEqual([
      { personTreffId: 'påmeldt', navn: 'Test påmeldt', deltakernummer: 7 },
      {
        personTreffId: 'usynligPåmeldt',
        navn: 'Test usynligPåmeldt',
        deltakernummer: undefined,
      },
    ]);
  });
});

test.describe('oppsummering per arbeidsgiver', () => {
  test('samler jobbsøkerne per arbeidsgiver, sortert på navn, med sum og interesser uten vurdering for seg', () => {
    const jobbsøker = (id: string, fornavn: string) => ({
      ...lagJobbsøker(id),
      fornavn,
    });
    const fremmøtte = [
      jobbsøker('p1', 'Ola'),
      jobbsøker('p2', 'Anne'),
      jobbsøker('p3', 'Kari'),
      jobbsøker('p4', 'Bjørn'),
    ];
    const treffgjennomføring = lagTreffgjennomføring({
      deltakernummer: [{ personTreffId: 'p1', deltakernummer: 3 }],
      interesser: [
        { personTreffId: 'p3', arbeidsgiverTreffId: 'ag1' },
        { personTreffId: 'p4', arbeidsgiverTreffId: 'ag1' },
      ],
      intervjufordelinger: [
        {
          arbeidsgiverTreffId: 'ag1',
          inkludertePersonTreffIder: ['p4'],
          ekskludertePersonTreffIder: [],
        },
      ],
      vurderinger: [
        lagVurdering('p1', 'ag1', {
          vurderingsstatus: 'AKTUELL',
          avtaltIntervju: true,
          avtaltIntervjuDato: '2027-01-15',
        }),
        lagVurdering('p2', 'ag1', { vurderingsstatus: 'IKKE_AKTUELL' }),
        lagVurdering('p2', 'ag2', { vurderingsstatus: 'KANSKJE' }),
      ],
    });
    const [ag1, ag2] = lagArbeidsgiverdetaljer({
      registreringer: lagVurderingsoversikt({
        treffgjennomføring,
        arbeidsgivere: [lagArbeidsgiver('ag1'), lagArbeidsgiver('ag2')],
        jobbsøkere: fremmøtte,
        formidlinger: [
          {
            id: 'formidling-p1',
            personTreffId: 'p1',
            arbeidsgiverTreffId: 'ag1',
            sperret: false,
          } as Formidling,
        ],
      }),
      treffgjennomføring,
    });

    expect(ag1.navn).toBe('Testarbeidsgiver ag1');
    expect(
      ag1.registreringer.map(({ navn, deltakernummer, registrering }) => [
        navn,
        deltakernummer,
        registrering.status,
        registrering.avtaltIntervjuDato,
        registrering.formidlet,
      ]),
    ).toEqual([
      ['Anne p2', undefined, 'IKKE_AKTUELL', null, false],
      ['Ola p1', 3, 'AKTUELL', '2027-01-15', true],
    ]);
    expect(ag1.sum).toEqual({
      aktuell: 1,
      kanskje: 0,
      ikkeAktuell: 1,
      avtaltIntervju: 1,
      formidlet: 1,
    });
    // Interesse uten vurdering teller ikke i summen.
    expect(
      ag1.interesserUtenVurdering.map(({ navn, status }) => [navn, status]),
    ).toEqual([
      ['Bjørn p4', 'SATT_OPP_IKKE_VURDERT'],
      ['Kari p3', 'ØNSKET_FIKK_IKKE_INTERVJU'],
    ]);

    expect(
      ag2.registreringer.map(({ personTreffId }) => personTreffId),
    ).toEqual(['p2']);
    expect(ag2.interesserUtenVurdering).toEqual([]);
  });
});
