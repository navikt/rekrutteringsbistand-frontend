import { lagTreffgjennomføring } from './testdata';
import type { Formidling } from '@/app/api/rekrutteringstreff/[...slug]/formidling/useFormidlinger';
import type { ArbeidsgiverDTO } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivere';
import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import type {
  TreffgjennomføringDTO,
  VurderingDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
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
  test('sorterer 2. intervju først, så aktuelle, så resten, og deretter på deltakernummer', () => {
    const fremmøtte = [
      'uten',
      'aktuell3',
      'intervju',
      'aktuell2',
      'utenNr',
    ].map((id) => lagJobbsøker(id));
    const oppsummering = lag({
      fremmøtte,
      treffgjennomføring: lagTreffgjennomføring({
        deltakernummer: [
          { personTreffId: 'uten', deltakernummer: 1 },
          { personTreffId: 'aktuell2', deltakernummer: 2 },
          { personTreffId: 'aktuell3', deltakernummer: 3 },
          { personTreffId: 'intervju', deltakernummer: 4 },
        ],
        vurderinger: [
          lagVurdering('aktuell3', 'ag1', { vurderingsstatus: 'AKTUELL' }),
          lagVurdering('aktuell2', 'ag2', { vurderingsstatus: 'AKTUELL' }),
          // 2. intervju går foran selv om vurderingen bare er «kanskje».
          lagVurdering('intervju', 'ag1', {
            vurderingsstatus: 'KANSKJE',
            avtaltIntervju: true,
          }),
          lagVurdering('utenNr', 'ag1', { vurderingsstatus: 'IKKE_AKTUELL' }),
        ],
      }),
    });

    expect(oppsummering.jobbsøkere.map((j) => j.personTreffId)).toEqual([
      'intervju',
      'aktuell2',
      'aktuell3',
      'uten',
      'utenNr',
    ]);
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
      ['ag2', 'MØTTE_IKKE_VURDERT'],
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
