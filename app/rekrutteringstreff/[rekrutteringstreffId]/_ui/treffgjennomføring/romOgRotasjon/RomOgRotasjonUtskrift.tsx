'use client';

import type { RomDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import Utskriftsdialog, {
  Utskriftsseksjon,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/Utskriftsdialog';
import { lagRomvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { KLOKKESLETT_CELLE_STYLE } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/romOgRotasjon/Rotasjonsmatrise';
import type {
  Arbeidsgiverplan,
  Romplan,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/romOgRotasjon/utskriftsplan';
import { BodyShort, Table, VStack } from '@navikt/ds-react';
import type { FC } from 'react';

export type Utskriftsvariant = 'arbeidsgivere' | 'jobbsøkere' | null;

interface Props {
  variant: Utskriftsvariant;
  romplaner: Romplan[];
  arbeidsgiverplaner: Arbeidsgiverplan[];
  rom: RomDTO[];
  navnForJobbsøker: (personTreffId: string) => string;
  navnForArbeidsgiver: (arbeidsgiverTreffId: string | null) => string;
  onLukk: () => void;
}

/** Utskrift av rotasjonsplanen, enten per rom (til jobbsøkere) eller per arbeidsgiver. */
const RomOgRotasjonUtskrift: FC<Props> = ({
  variant,
  romplaner,
  arbeidsgiverplaner,
  rom,
  navnForJobbsøker,
  navnForArbeidsgiver,
  onLukk,
}) => {
  const tilJobbsøkere = variant === 'jobbsøkere';
  const romvisning = lagRomvisning(rom);

  return (
    <Utskriftsdialog
      åpen={variant !== null}
      tittel={
        tilJobbsøkere ? 'Utskrift til jobbsøkere' : 'Utskrift til arbeidsgivere'
      }
      dokumenttittel={
        tilJobbsøkere
          ? 'WorkOp-romplan-jobbsokere'
          : 'WorkOp-romplan-arbeidsgivere'
      }
      sidestil='@page { size: portrait; }'
      onLukk={onLukk}
    >
      {tilJobbsøkere
        ? romplaner.map((romplan) => {
            const jobbsøkereIRommet =
              rom.find(({ romnummer }) => romnummer === romplan.romnummer)
                ?.jobbsøkere ?? [];

            return (
              <Utskriftsseksjon
                key={romplan.romnummer}
                headingId={`workop-utskrift-rom-${romplan.romnummer}`}
                tittel={romvisning(romplan.romnummer)}
              >
                <BodyShort spacing={jobbsøkereIRommet.length === 0}>
                  {jobbsøkereIRommet.length === 0
                    ? 'Ingen jobbsøkere'
                    : 'Jobbsøkere:'}
                </BodyShort>
                {jobbsøkereIRommet.length > 0 && (
                  <VStack as='ul' gap='space-2' marginBlock='space-0 space-16'>
                    {jobbsøkereIRommet.map((personTreffId) => (
                      <BodyShort as='li' key={personTreffId}>
                        {navnForJobbsøker(personTreffId)}
                      </BodyShort>
                    ))}
                  </VStack>
                )}
                <Table size='small'>
                  <caption className='sr-only'>
                    Arbeidsgivere som kommer til {romvisning(romplan.romnummer)}
                  </caption>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell
                        scope='col'
                        className='whitespace-nowrap'
                        style={KLOKKESLETT_CELLE_STYLE}
                      >
                        Klokkeslett
                      </Table.HeaderCell>
                      <Table.HeaderCell scope='col'>
                        Arbeidsgiver
                      </Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {romplan.poster.map((post) => (
                      <Table.Row key={post.startKlokkeslett}>
                        <Table.HeaderCell
                          scope='row'
                          className='whitespace-nowrap'
                          style={KLOKKESLETT_CELLE_STYLE}
                        >
                          {post.startKlokkeslett}–{post.sluttKlokkeslett}
                        </Table.HeaderCell>
                        <Table.DataCell>
                          {navnForArbeidsgiver(post.arbeidsgiverTreffId)}
                        </Table.DataCell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              </Utskriftsseksjon>
            );
          })
        : arbeidsgiverplaner.map((arbeidsgiverplan) => (
            <Utskriftsseksjon
              key={arbeidsgiverplan.arbeidsgiverTreffId}
              headingId={`workop-utskrift-arbeidsgiver-${arbeidsgiverplan.arbeidsgiverTreffId}`}
              tittel={navnForArbeidsgiver(arbeidsgiverplan.arbeidsgiverTreffId)}
            >
              <Table size='small'>
                <caption className='sr-only'>
                  Rom arbeidsgiveren skal til, per klokkeslett
                </caption>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell
                      scope='col'
                      className='whitespace-nowrap'
                      style={KLOKKESLETT_CELLE_STYLE}
                    >
                      Klokkeslett
                    </Table.HeaderCell>
                    <Table.HeaderCell scope='col'>Rom</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {arbeidsgiverplan.poster.map((post) => (
                    <Table.Row key={post.startKlokkeslett}>
                      <Table.HeaderCell
                        scope='row'
                        className='whitespace-nowrap'
                        style={KLOKKESLETT_CELLE_STYLE}
                      >
                        {post.startKlokkeslett}–{post.sluttKlokkeslett}
                      </Table.HeaderCell>
                      <Table.DataCell className='wrap-anywhere'>
                        {post.romnummer === null
                          ? 'Venter'
                          : romvisning(post.romnummer)}
                      </Table.DataCell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </Utskriftsseksjon>
          ))}
    </Utskriftsdialog>
  );
};

export default RomOgRotasjonUtskrift;
