'use client';

import {
  ROMNAVN_MAKS_LENGDE,
  RomnavnSchema,
  type RomnavnDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/romnavn';
import type { RomDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import DatagrunnlagFeil from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/DatagrunnlagFeil';
import Feilvarsel from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/Feilvarsel';
import type { TreffgjennomføringOppdatering } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/treffgjennomføringStegProps';
import { zodResolver } from '@hookform/resolvers/zod';
import { BodyLong, Button, Modal, TextField, VStack } from '@navikt/ds-react';
import { useId, type FC } from 'react';
import { useForm } from 'react-hook-form';

interface SkjemaProps {
  rom: RomDTO[];
  navnPåStartarbeidsgiver: (romnummer: number) => string | undefined;
  lagrer: boolean;
  feil: string | null;
  oppdatering: TreffgjennomføringOppdatering;
  onLagre: (romnavn: RomnavnDTO) => Promise<boolean>;
  onLukk: () => void;
}

const Romnavnskjema: FC<SkjemaProps> = ({
  rom,
  navnPåStartarbeidsgiver,
  lagrer,
  feil,
  oppdatering,
  onLagre,
  onLukk,
}) => {
  const skjemaId = useId();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<RomnavnDTO>({
    resolver: zodResolver(RomnavnSchema),
    defaultValues: {
      romnavn: rom.map(({ romnummer, navn }) => ({
        romnummer,
        navn: navn ?? '',
      })),
    },
  });
  // Rommene i skjemaet står fast mens dialogen er åpen, også når en feilet
  // lagring henter ny tilstand.
  const felt = getValues('romnavn');
  const antallRomErEndret = felt.length !== rom.length;
  const { tilstandErUbekreftet, henterPåNytt, prøvHentingPåNytt } = oppdatering;

  const lagre = handleSubmit(async (verdier) => {
    if (await onLagre(verdier)) onLukk();
  });

  return (
    <>
      <Modal.Body>
        <form
          id={skjemaId}
          onSubmit={(hendelse) => void lagre(hendelse)}
          noValidate
        >
          <VStack gap='space-20'>
            <BodyLong>
              Navnene vises på skjermen og i utskriftene, og kan ha maks{' '}
              {ROMNAVN_MAKS_LENGDE} tegn. Lar du feltet stå tomt, brukes
              romnummeret, for eksempel «Rom 1». Ikke skriv personopplysninger.
            </BodyLong>
            {felt.map(({ romnummer }, indeks) => {
              const arbeidsgiver = navnPåStartarbeidsgiver(romnummer);
              return (
                <TextField
                  key={romnummer}
                  {...register(`romnavn.${indeks}.navn`, {
                    // Like navn gir feil i flere felt, så alle kontrolleres på nytt.
                    deps: felt.map((_, i) => `romnavn.${i}.navn` as const),
                  })}
                  label={`Rom ${romnummer}`}
                  description={arbeidsgiver && `Starter her: ${arbeidsgiver}`}
                  error={errors.romnavn?.[indeks]?.navn?.message}
                  maxLength={ROMNAVN_MAKS_LENGDE}
                  readOnly={lagrer}
                  autoComplete='off'
                />
              );
            })}
            {tilstandErUbekreftet ? (
              <DatagrunnlagFeil
                henter={henterPåNytt}
                onHentPåNytt={prøvHentingPåNytt}
                tittel='Vi vet ikke om romnavnene ble lagret'
                beskrivelse='Vi kunne ikke hente oppdatert gjennomføring. Det du har skrevet, er beholdt. Hent på nytt før du fortsetter.'
              />
            ) : (
              feil && (
                <Feilvarsel>
                  {antallRomErEndret
                    ? 'Romnavnene ble ikke lagret fordi antall rom er endret. Lukk dialogen og åpne den på nytt.'
                    : feil}
                </Feilvarsel>
              )
            )}
          </VStack>
        </form>
      </Modal.Body>
      <Modal.Footer>
        <Button
          type='submit'
          form={skjemaId}
          loading={lagrer && !tilstandErUbekreftet}
          disabled={lagrer || antallRomErEndret}
        >
          Lagre romnavn
        </Button>
        <Button
          type='button'
          variant='secondary'
          disabled={lagrer && !tilstandErUbekreftet}
          onClick={onLukk}
        >
          Avbryt
        </Button>
      </Modal.Footer>
    </>
  );
};

interface Props extends SkjemaProps {
  åpen: boolean;
}

/**
 * Gir alle rommene navn samlet. Portalen holder dialogen utenfor stegets
 * fieldset, som deaktiveres når tilstanden er ubekreftet.
 */
const RomnavnDialog: FC<Props> = ({ åpen, ...skjemaProps }) => (
  <Modal
    portal
    open={åpen}
    header={{ heading: 'Endre romnavn' }}
    width='small'
    onBeforeClose={() =>
      !skjemaProps.lagrer || skjemaProps.oppdatering.tilstandErUbekreftet
    }
    onClose={skjemaProps.onLukk}
  >
    {åpen && <Romnavnskjema {...skjemaProps} />}
  </Modal>
);

export default RomnavnDialog;
