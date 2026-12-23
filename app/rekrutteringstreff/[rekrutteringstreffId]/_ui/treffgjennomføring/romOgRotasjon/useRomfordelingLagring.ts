'use client';

import {
  fordelRom,
  lagreRomnavn,
  oppdaterRomplassering,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/mutations';
import type { RomnavnDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/romnavn';
import type { Romvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import type { TreffgjennomføringOppdatering } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/treffgjennomføringStegProps';
import { useBekreftetLagring } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/useBekreftetLagring';

interface Props {
  rekrutteringstreffId: string;
  navnPåJobbsøker: (personTreffId: string) => string;
  romvisning: Romvisning;
  oppdatering: TreffgjennomføringOppdatering;
}

export const useRomfordelingLagring = ({
  rekrutteringstreffId,
  navnPåJobbsøker,
  romvisning,
  oppdatering,
}: Props) => {
  const { lagrer, feil, harFeil, statusmelding, utfør, nullstillFeil } =
    useBekreftetLagring(oppdatering);

  const flyttOgLagre = (personTreffId: string, målromnummer: number) => {
    const navn = navnPåJobbsøker(personTreffId);
    return utfør(
      () =>
        oppdaterRomplassering(
          rekrutteringstreffId,
          personTreffId,
          målromnummer,
        ),
      {
        lagret: `${navn} er flyttet til ${romvisning(målromnummer)}.`,
        feil: `Vi kunne ikke bekrefte flyttingen av ${navn}. Rommene er oppdatert fra serveren. Se over plasseringen før du gjør nye endringer.`,
      },
    );
  };

  const fordelPåNytt = () =>
    utfør(() => fordelRom(rekrutteringstreffId), {
      lagret: 'Alle fremmøtte er fordelt på nytt.',
      feil: 'Vi kunne ikke bekrefte den nye fordelingen. Rommene er oppdatert fra serveren. Se over fordelingen før du gjør nye endringer.',
    });

  const endreRomnavn = (romnavn: RomnavnDTO) =>
    utfør(() => lagreRomnavn(rekrutteringstreffId, romnavn), {
      lagret: 'Romnavnene er lagret.',
      feil: 'Vi kunne ikke bekrefte at romnavnene ble lagret. Se over navnene og prøv igjen.',
    });

  return {
    lagrerRom: lagrer,
    feil,
    harFeil,
    statusmelding,
    flyttOgLagre,
    fordelPåNytt,
    endreRomnavn,
    nullstillFeil,
  };
};
