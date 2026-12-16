import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import {
  harRegistreringer,
  type Treffgjennomføringsregistreringer,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
import { beskrivRegistreringer } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/beskrivRegistreringer';
import { romvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { AvkortetTekst } from '@/components/AvkortetTekst';
import {
  BodyShort,
  Box,
  Checkbox,
  HStack,
  Tag,
  Tooltip,
} from '@navikt/ds-react';
import { useId } from 'react';

interface Props {
  jobbsøker: JobbsøkerDTO;
  navn: string;
  erMøtt: boolean;
  /** Rommet jobbsøkeren er fordelt til. Mangler før rommet er kjent, og på treff uten rom. */
  romnummer?: number;
  registreringer: Treffgjennomføringsregistreringer;
  venter: boolean;
  feil: string | null;
  onToggleOppmøte: (skalMøte: boolean) => void;
}

export default function Oppmøterad({
  jobbsøker,
  navn,
  erMøtt,
  romnummer,
  registreringer,
  venter,
  feil,
  onToggleOppmøte,
}: Props) {
  const feilId = useId();
  const romId = useId();
  // Mens oppmøtet lagres, kan rommet endre seg. Taggen vises først når svaret er kommet.
  const visRom = erMøtt && romnummer !== undefined && !venter;
  const beskrivelser = [visRom && romId, feil && feilId].filter(Boolean);
  const erLåst = erMøtt && harRegistreringer(registreringer);
  const forklaring = erLåst
    ? `Kan ikke fjerne oppmøte fordi jobbsøkeren har ${beskrivRegistreringer(registreringer).join(' og ')}. Nullstill disse først.`
    : null;
  const avkrysning = (
    <Checkbox
      hideLabel
      checked={erMøtt}
      disabled={erLåst}
      onChange={(event) => onToggleOppmøte(event.target.checked)}
      aria-label={
        forklaring
          ? `${navn} har oppmøte registrert. ${forklaring}`
          : venter
            ? `Lagrer oppmøte for ${navn}`
            : `Registrer oppmøte for ${navn}`
      }
      aria-invalid={Boolean(feil)}
      aria-describedby={
        beskrivelser.length > 0 ? beskrivelser.join(' ') : undefined
      }
    >
      {forklaring ?? `Registrer oppmøte for ${navn}`}
    </Checkbox>
  );

  return (
    <Box as='li' background='neutral-softA' padding='space-6' borderRadius='8'>
      <HStack align='center' justify='space-between' gap='space-8' wrap={false}>
        <div className='min-w-0'>
          <BodyShort weight='semibold'>
            <AvkortetTekst>{navn}</AvkortetTekst>
          </BodyShort>
          <BodyShort size='small' className='text-text-subtle'>
            {jobbsøker.fødselsnummer
              ? `f.nr. ${jobbsøker.fødselsnummer}`
              : 'Ikke tilgjengelig'}
          </BodyShort>
          {feil && (
            <BodyShort
              id={feilId}
              size='small'
              className='text-(--ax-text-danger)'
            >
              {feil}
            </BodyShort>
          )}
        </div>
        <Box paddingInline='space-0 space-8' className='shrink-0'>
          <HStack align='center' gap='space-8' wrap={false}>
            {visRom && (
              <Tag id={romId} size='small' variant='moderate'>
                {romvisning(romnummer)}
              </Tag>
            )}
            {forklaring ? (
              <Tooltip content={forklaring}>
                <span tabIndex={0} className='inline-flex'>
                  {avkrysning}
                </span>
              </Tooltip>
            ) : (
              avkrysning
            )}
          </HStack>
        </Box>
      </HStack>
    </Box>
  );
}
