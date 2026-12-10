'use client';

import { erTreffgjennomføringTilgjengelig } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringTilgjengelighet';
import { useTreffgjennomføring } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/useTreffgjennomføring';
import {
  fårJobbsøkereNyttRomVedSletting,
  lagStartromoppslag,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';

export const romendringVedSlettingTekst =
  'Noen jobbsøkere får nytt romnummer når du sletter arbeidsgiveren. Har du skrevet romnummer på intervjukortene, må du sjekke kortene etterpå.';

/**
 * Gir advarselsteksten for slettedialogen når slettingen flytter jobbsøkere
 * til et annet romnummer, og startrommet til arbeidsgiveren for feilteksten.
 * Romfordeling finnes bare på WorkOp-treff, og bare
 * eieren kan slette, så treffgjennomføringen hentes bare da.
 */
export const useRomendringVedSletting = ({
  rekrutteringstreffId,
  erWorkOp,
  erEier,
}: {
  rekrutteringstreffId: string;
  erWorkOp: boolean;
  erEier: boolean;
}) => {
  const hentes = erWorkOp && erEier && erTreffgjennomføringTilgjengelig(true);
  const { data } = useTreffgjennomføring(
    hentes ? rekrutteringstreffId : undefined,
  );
  const startrom = data
    ? lagStartromoppslag(data.arbeidsgiverRekkefølge)
    : undefined;
  return {
    advarselVedSletting: (
      arbeidsgiverTreffId: string | undefined,
    ): string | undefined =>
      fårJobbsøkereNyttRomVedSletting(data, arbeidsgiverTreffId)
        ? romendringVedSlettingTekst
        : undefined,
    startromnummer: (
      arbeidsgiverTreffId: string | undefined,
    ): number | undefined =>
      arbeidsgiverTreffId ? startrom?.get(arbeidsgiverTreffId) : undefined,
  };
};
