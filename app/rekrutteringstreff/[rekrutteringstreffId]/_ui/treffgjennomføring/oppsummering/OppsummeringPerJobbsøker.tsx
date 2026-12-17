'use client';

import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import { usePåmeldteUtenOppmøte } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/usePåmeldteUtenOppmøte';
import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { FRYST_KOLONNE_KLASSE } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/uuKlasser';
import OppsummeringPerJobbsøkerUtskrift from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/OppsummeringPerJobbsøkerUtskrift';
import {
  formaterPersonlinje,
  lagOppsummeringPerJobbsøker,
  type Personlinje,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummeringPerJobbsøker';
import type { VurderingerForArbeidsgiver } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/vurderingsoversikt';
import { BodyShort, Heading, Link, Table, VStack } from '@navikt/ds-react';
import { type FC, useMemo, useState } from 'react';

const TALLKOLONNER = [
  'Aktuell',
  'Kanskje',
  'Ikke aktuell',
  '2. intervju',
  'Formidlet',
] as const;

const PåmeldtUtenOppmøte: FC<{
  personer: Personlinje[];
  laster: boolean;
  feil: boolean;
}> = ({ personer, laster, feil }) => (
  <section aria-labelledby='workop-oppsummering-pameldt-uten-oppmote-heading'>
    <Heading
      id='workop-oppsummering-pameldt-uten-oppmote-heading'
      level='5'
      size='xsmall'
      spacing
    >
      Påmeldt, men møtte ikke
    </Heading>
    {feil ? (
      <BodyShort>Klarte ikke å hente listen.</BodyShort>
    ) : laster ? (
      <BodyShort>Henter …</BodyShort>
    ) : personer.length === 0 ? (
      <BodyShort>Ingen</BodyShort>
    ) : (
      <VStack as='ul' gap='space-4' className='m-0 list-none p-0'>
        {personer.map((person) => (
          <BodyShort as='li' key={person.personTreffId}>
            {formaterPersonlinje(person)}
          </BodyShort>
        ))}
      </VStack>
    )}
  </section>
);

interface Props {
  rekrutteringstreffId: string;
  treffgjennomføring: TreffgjennomføringDTO;
  registreringer: VurderingerForArbeidsgiver[];
  fremmøtte: JobbsøkerDTO[];
  formidlingerFeil: boolean;
}

/**
 * Tabell med én rad per jobbsøker som møtte. Navnet åpner oppsummeringen for
 * den ene jobbsøkeren, med forhåndsvisning og utskrift.
 */
const OppsummeringPerJobbsøker: FC<Props> = ({
  rekrutteringstreffId,
  treffgjennomføring,
  registreringer,
  fremmøtte,
  formidlingerFeil,
}) => {
  const påmeldte = usePåmeldteUtenOppmøte(rekrutteringstreffId);
  const [valgtId, setValgtId] = useState<string | null>(null);
  const [visUtskrift, setVisUtskrift] = useState(false);

  const oppsummering = useMemo(
    () =>
      lagOppsummeringPerJobbsøker({
        registreringer,
        treffgjennomføring,
        fremmøtte,
        ikkeFremmøtte: påmeldte.data ?? [],
      }),
    [registreringer, treffgjennomføring, fremmøtte, påmeldte.data],
  );
  const valgt =
    oppsummering.jobbsøkere.find((j) => j.personTreffId === valgtId) ?? null;

  return (
    <VStack gap='space-16'>
      <section aria-labelledby='workop-oppsummering-jobbsokere-heading'>
        <Heading
          id='workop-oppsummering-jobbsokere-heading'
          level='4'
          size='xsmall'
          spacing
        >
          Per jobbsøker
        </Heading>
        {oppsummering.jobbsøkere.length === 0 ? (
          <BodyShort>Ingen jobbsøkere har møtt opp.</BodyShort>
        ) : (
          <>
            <BodyShort spacing>
              Klikk på navnet til den enkelte jobbsøker for å se detaljer.
            </BodyShort>
            <div className='overflow-x-auto'>
              <Table
                size='small'
                zebraStripes
                className='table-fixed'
                style={{ width: 'max-content' }}
              >
                <caption className='sr-only'>
                  Vurderinger og formidlinger per jobbsøker. Velg navnet for å
                  se og skrive ut oppsummeringen for jobbsøkeren.
                </caption>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell
                      scope='col'
                      className={`w-64 align-bottom ${FRYST_KOLONNE_KLASSE}`}
                    >
                      Jobbsøker
                    </Table.HeaderCell>
                    {TALLKOLONNER.map((kolonne) => (
                      <Table.HeaderCell
                        key={kolonne}
                        scope='col'
                        align='center'
                        className='w-32 align-bottom'
                      >
                        {kolonne}
                      </Table.HeaderCell>
                    ))}
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {oppsummering.jobbsøkere.map((jobbsøker) => (
                    <Table.Row key={jobbsøker.personTreffId}>
                      <Table.HeaderCell
                        scope='row'
                        className={`max-w-64 ${FRYST_KOLONNE_KLASSE}`}
                      >
                        <Link
                          as='button'
                          type='button'
                          aria-haspopup='dialog'
                          className='cursor-pointer text-left'
                          onClick={() => {
                            setValgtId(jobbsøker.personTreffId);
                            setVisUtskrift(true);
                          }}
                        >
                          {formaterPersonlinje(jobbsøker)}
                        </Link>
                      </Table.HeaderCell>
                      <Table.DataCell align='center'>
                        {jobbsøker.sum.aktuell}
                      </Table.DataCell>
                      <Table.DataCell align='center'>
                        {jobbsøker.sum.kanskje}
                      </Table.DataCell>
                      <Table.DataCell align='center'>
                        {jobbsøker.sum.ikkeAktuell}
                      </Table.DataCell>
                      <Table.DataCell align='center'>
                        {jobbsøker.sum.avtaltIntervju}
                      </Table.DataCell>
                      <Table.DataCell align='center'>
                        {jobbsøker.sum.formidlet}
                      </Table.DataCell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </div>
          </>
        )}
      </section>

      <PåmeldtUtenOppmøte
        personer={oppsummering.påmeldtUtenOppmøte}
        laster={påmeldte.isLoading}
        feil={Boolean(påmeldte.error)}
      />

      <OppsummeringPerJobbsøkerUtskrift
        jobbsøker={valgt}
        åpen={visUtskrift}
        onLukk={() => setVisUtskrift(false)}
        formidlingerFeil={formidlingerFeil}
      />
    </VStack>
  );
};

export default OppsummeringPerJobbsøker;
