'use client';

import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { FRYST_KOLONNE_KLASSE } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/uuKlasser';
import OppsummeringPerArbeidsgiverUtskrift from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/OppsummeringPerArbeidsgiverUtskrift';
import { lagArbeidsgiverdetaljer } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagArbeidsgiverdetaljer';
import type { OppsummeringForArbeidsgiver } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummering';
import type { VurderingerForArbeidsgiver } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/vurderingsoversikt';
import { BodyShort, Heading, Link, Table } from '@navikt/ds-react';
import { useMemo, useState } from 'react';

interface Props {
  rader: OppsummeringForArbeidsgiver[];
  registreringer: VurderingerForArbeidsgiver[];
  treffgjennomføring: TreffgjennomføringDTO;
  formidlingerFeil: boolean;
}

/**
 * Tabell med én rad per arbeidsgiver. Navnet åpner oppsummeringen for den ene
 * arbeidsgiveren, med forhåndsvisning og utskrift.
 */
export default function OppsummeringPerArbeidsgiver({
  rader,
  registreringer,
  treffgjennomføring,
  formidlingerFeil,
}: Props) {
  const [valgtId, setValgtId] = useState<string | null>(null);
  const [visUtskrift, setVisUtskrift] = useState(false);

  const detaljer = useMemo(
    () => lagArbeidsgiverdetaljer({ registreringer, treffgjennomføring }),
    [registreringer, treffgjennomføring],
  );
  const valgt = detaljer.find((d) => d.arbeidsgiverTreffId === valgtId) ?? null;

  return (
    <section aria-labelledby='workop-oppsummering-arbeidsgivere-heading'>
      <Heading
        id='workop-oppsummering-arbeidsgivere-heading'
        level='4'
        size='xsmall'
        spacing
      >
        Per arbeidsgiver
      </Heading>
      {rader.length === 0 ? (
        <BodyShort>Ingen arbeidsgivere er registrert ennå.</BodyShort>
      ) : (
        <>
          <BodyShort spacing>
            Klikk på navnet til den enkelte arbeidsgiver for å se detaljer.
          </BodyShort>
          <div className='overflow-x-auto'>
            <Table
              size='small'
              zebraStripes
              className='table-fixed'
              style={{ width: 'max-content' }}
            >
              <caption className='sr-only'>
                Vurderinger og formidlinger per arbeidsgiver. Velg navnet for å
                se og skrive ut oppsummeringen for arbeidsgiveren.
              </caption>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell
                    scope='col'
                    className={`w-64 align-bottom ${FRYST_KOLONNE_KLASSE}`}
                  >
                    Arbeidsgiver
                  </Table.HeaderCell>
                  <Table.HeaderCell
                    scope='col'
                    align='center'
                    className='w-32 align-bottom'
                  >
                    Vurdert
                  </Table.HeaderCell>
                  <Table.HeaderCell
                    scope='col'
                    align='center'
                    className='w-32 align-bottom'
                  >
                    Aktuelle
                  </Table.HeaderCell>
                  <Table.HeaderCell
                    scope='col'
                    align='center'
                    className='w-32 align-bottom'
                  >
                    Andre intervju
                  </Table.HeaderCell>
                  <Table.HeaderCell
                    scope='col'
                    align='center'
                    className='w-32 align-bottom'
                  >
                    Formidlet
                  </Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {rader.map((rad) => (
                  <Table.Row key={rad.arbeidsgiverTreffId}>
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
                          setValgtId(rad.arbeidsgiverTreffId);
                          setVisUtskrift(true);
                        }}
                      >
                        {rad.navn}
                      </Link>
                    </Table.HeaderCell>
                    <Table.DataCell align='center'>
                      {rad.antallVurdert}
                    </Table.DataCell>
                    <Table.DataCell align='center'>
                      {rad.aktuelle}
                    </Table.DataCell>
                    <Table.DataCell align='center'>
                      {rad.avtaltIntervju}
                    </Table.DataCell>
                    <Table.DataCell align='center'>
                      {rad.formidlet}
                    </Table.DataCell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
        </>
      )}

      <OppsummeringPerArbeidsgiverUtskrift
        arbeidsgiver={valgt}
        åpen={visUtskrift}
        onLukk={() => setVisUtskrift(false)}
        formidlingerFeil={formidlingerFeil}
      />
    </section>
  );
}
