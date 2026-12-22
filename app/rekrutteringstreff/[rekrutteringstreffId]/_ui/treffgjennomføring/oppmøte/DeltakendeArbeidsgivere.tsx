import type { ArbeidsgiverDTO } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivere';
import type { Romvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { AvkortetTekst } from '@/components/AvkortetTekst';
import { BodyShort, Box, Heading, Tag, VStack } from '@navikt/ds-react';

interface Props {
  arbeidsgivere: ArbeidsgiverDTO[];
  /** Startrom per arbeidsgiverTreffId. Tomt før rotasjonen finnes og på andre treff enn WorkOp. */
  startrom?: Map<string, number>;
  romvisning: Romvisning;
}

const startromFor = (
  arbeidsgiver: ArbeidsgiverDTO,
  startrom: Map<string, number>,
) =>
  arbeidsgiver.arbeidsgiverTreffId
    ? startrom.get(arbeidsgiver.arbeidsgiverTreffId)
    : undefined;

export default function DeltakendeArbeidsgivere({
  arbeidsgivere,
  startrom = new Map(),
  romvisning,
}: Props) {
  // Arbeidsgivere uten startrom kommer sist og beholder rekkefølgen sin.
  const sorterte =
    startrom.size === 0
      ? arbeidsgivere
      : [...arbeidsgivere].sort(
          (a, b) =>
            (startromFor(a, startrom) ?? Infinity) -
            (startromFor(b, startrom) ?? Infinity),
        );

  return (
    <section aria-labelledby='treffgjennomføring-arbeidsgivere-heading'>
      <Heading
        id='treffgjennomføring-arbeidsgivere-heading'
        level='3'
        size='small'
        spacing
      >
        Arbeidsgivere
      </Heading>
      <BodyShort spacing>
        {arbeidsgivere.length}{' '}
        {arbeidsgivere.length === 1
          ? 'arbeidsgiver deltar'
          : 'arbeidsgivere deltar'}
      </BodyShort>
      {arbeidsgivere.length > 0 && (
        <Box background='neutral-soft' borderRadius='8' padding='space-8'>
          <VStack as='ul' gap='space-4'>
            {sorterte.map((arbeidsgiver) => {
              const rom = startromFor(arbeidsgiver, startrom);
              return (
                <Box
                  as='li'
                  key={
                    arbeidsgiver.arbeidsgiverTreffId ??
                    arbeidsgiver.organisasjonsnummer
                  }
                  background='neutral-softA'
                  padding='space-6'
                  borderRadius='8'
                >
                  <BodyShort weight='semibold'>
                    <AvkortetTekst>{arbeidsgiver.navn}</AvkortetTekst>
                  </BodyShort>
                  <BodyShort size='small' className='text-text-subtle'>
                    org.nr. {arbeidsgiver.organisasjonsnummer}
                  </BodyShort>
                  {rom !== undefined && (
                    // Samme grå tagg som rommet på jobbsøkerradene i Oppmøterad.
                    <div className='mt-1'>
                      <Tag
                        size='small'
                        variant='moderate'
                        className='wrap-anywhere'
                      >
                        Starter i {romvisning(rom)}
                      </Tag>
                    </div>
                  )}
                </Box>
              );
            })}
          </VStack>
        </Box>
      )}
    </section>
  );
}
