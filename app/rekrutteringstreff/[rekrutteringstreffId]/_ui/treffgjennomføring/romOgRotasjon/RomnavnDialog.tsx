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
import type { useRomnavnDialog } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/romOgRotasjon/useRomnavnDialog';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BodyLong,
  BodyShort,
  Button,
  Modal,
  TextField,
  VStack,
} from '@navikt/ds-react';
import { useEffect, useId, type FC } from 'react';
import { useForm } from 'react-hook-form';

interface SkjemaProps {
  rom: RomDTO[];
  navnPåStartarbeidsgiver: (romnummer: number) => string | undefined;
  lagrer: boolean;
  feil: string | null;
  fokuserFørsteFelt: boolean;
  oppdatering: TreffgjennomføringOppdatering;
  onLagre: (romnavn: RomnavnDTO) => Promise<boolean>;
  onLukk: () => void;
}

const Romnavnskjema: FC<SkjemaProps> = ({
  rom,
  navnPåStartarbeidsgiver,
  lagrer,
  feil,
  fokuserFørsteFelt,
  oppdatering,
  onLagre,
  onLukk,
}) => {
  const skjemaId = useId();
  const {
    register,
    handleSubmit,
    getValues,
    setFocus,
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

  // «Hent på nytt» forsvinner når skjemaet vises, så fokus må flyttes.
  useEffect(() => {
    if (fokuserFørsteFelt) setFocus('romnavn.0.navn');
  }, [fokuserFørsteFelt, setFocus]);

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
                    ? 'Antall rom er endret, og vi vet ikke om romnavnene ble lagret. Lukk dialogen, åpne den på nytt og se over navnene.'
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

interface HentingProps {
  dialog: ReturnType<typeof useRomnavnDialog>;
  onLukk: () => void;
}

const Romnavnhenting: FC<HentingProps> = ({ dialog, onLukk }) => (
  <>
    <Modal.Body>
      <div role='status'>
        {!dialog.hentingFeilet && <BodyShort>Henter romnavnene.</BodyShort>}
      </div>
      {dialog.hentingFeilet && (
        <DatagrunnlagFeil
          henter={dialog.henter}
          onHentPåNytt={dialog.hentPåNytt}
          tittel='Kunne ikke hente romnavnene'
          beskrivelse='Andre kan ha endret navnene. Hent dem på nytt før du redigerer.'
        />
      )}
    </Modal.Body>
    <Modal.Footer>
      <Button type='button' variant='secondary' onClick={onLukk}>
        Avbryt
      </Button>
    </Modal.Footer>
  </>
);

type Props = Omit<SkjemaProps, 'fokuserFørsteFelt'> & HentingProps;

/**
 * Gir alle rommene navn samlet. Portalen holder dialogen utenfor stegets
 * fieldset, som deaktiveres når tilstanden er ubekreftet.
 */
const RomnavnDialog: FC<Props> = ({ dialog, ...skjemaProps }) => (
  <Modal
    portal
    open={dialog.åpen}
    header={{ heading: 'Endre romnavn' }}
    width='small'
    onBeforeClose={() =>
      !skjemaProps.lagrer || skjemaProps.oppdatering.tilstandErUbekreftet
    }
    onClose={skjemaProps.onLukk}
  >
    {dialog.åpen &&
      (dialog.henter || dialog.hentingFeilet ? (
        <Romnavnhenting dialog={dialog} onLukk={skjemaProps.onLukk} />
      ) : (
        <Romnavnskjema
          {...skjemaProps}
          fokuserFørsteFelt={dialog.erHentetEtterFeil}
        />
      ))}
  </Modal>
);

export default RomnavnDialog;
