'use client';

import type { Romvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { FRYST_KOLONNE_KLASSE } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/uuKlasser';
import type { Rotasjonsrunde } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/romOgRotasjon/rotasjonsplan';
import { Heading, Table } from '@navikt/ds-react';
import type { FC } from 'react';

/** Luft mellom klokkeslettkolonnen og resten av tabellen. */
export const KLOKKESLETT_CELLE_STYLE = {
  paddingInlineEnd: 'var(--ax-space-32)',
};

/**
 * Navnene brytes over flere linjer i stedet for å avkortes. Matrisen er bare
 * til visning, og avkortet tekst ville gitt et tabulatorstopp per celle.
 */
const NAVN_KLASSE = 'block min-w-28 max-w-48 wrap-break-word';

interface Props {
  rotasjonsplan: Rotasjonsrunde[];
  /** Vis «Venter»-kolonnen, dvs. når det er flere arbeidsgivere enn rom. */
  harVenteplasser: boolean;
  romvisning: Romvisning;
  navnForArbeidsgiver: (arbeidsgiverTreffId: string | null) => string;
}

const Rotasjonsmatrise: FC<Props> = ({
  rotasjonsplan,
  harVenteplasser,
  romvisning,
  navnForArbeidsgiver,
}) => {
  const romIRotasjonen = rotasjonsplan[0]?.rom ?? [];

  return (
    <section aria-labelledby='workop-rotasjonsmatrise-heading'>
      <Heading
        id='workop-rotasjonsmatrise-heading'
        level='4'
        size='xsmall'
        spacing
      >
        Hvem er i hvilket rom
      </Heading>
      <div className='overflow-x-auto'>
        <Table size='small' zebraStripes>
          <caption className='sr-only'>
            Arbeidsgivernes rotasjonsplan per runde og rom
          </caption>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell
                scope='col'
                className={`whitespace-nowrap ${FRYST_KOLONNE_KLASSE}`}
                style={KLOKKESLETT_CELLE_STYLE}
              >
                Klokkeslett
              </Table.HeaderCell>
              {romIRotasjonen.map((rom) => (
                <Table.HeaderCell scope='col' key={rom.romnummer}>
                  <span className={NAVN_KLASSE}>
                    {romvisning(rom.romnummer)}
                  </span>
                </Table.HeaderCell>
              ))}
              {harVenteplasser && (
                <Table.HeaderCell scope='col'>Venter</Table.HeaderCell>
              )}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {rotasjonsplan.map((runde) => (
              <Table.Row key={runde.runde}>
                <Table.HeaderCell
                  scope='row'
                  className={`whitespace-nowrap ${FRYST_KOLONNE_KLASSE}`}
                  style={KLOKKESLETT_CELLE_STYLE}
                >
                  {runde.startKlokkeslett}–{runde.sluttKlokkeslett}
                </Table.HeaderCell>
                {runde.rom.map((rom) => (
                  <Table.DataCell key={rom.romnummer}>
                    <span className={NAVN_KLASSE}>
                      {navnForArbeidsgiver(rom.arbeidsgiverTreffId)}
                    </span>
                  </Table.DataCell>
                ))}
                {harVenteplasser && (
                  <Table.DataCell>
                    <span className={NAVN_KLASSE}>
                      {runde.ventendeArbeidsgivere.length > 0
                        ? runde.ventendeArbeidsgivere
                            .map(navnForArbeidsgiver)
                            .join(', ')
                        : 'Ingen'}
                    </span>
                  </Table.DataCell>
                )}
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </div>
    </section>
  );
};

export default Rotasjonsmatrise;
