'use client';

import { useTreffgjennomføring } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/useTreffgjennomføring';
import {
  fårJobbsøkereNyttRomVedSletting,
  lagStartromoppslag,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { useCallback, useRef, useState } from 'react';

export const romendringVedSlettingTekst =
  'Noen jobbsøkere får nytt romnummer når du sletter arbeidsgiveren. Har du skrevet romnummer på intervjukortene, må du sjekke kortene etterpå.';

export const ukjentRomendringVedSlettingTekst =
  'Vi fikk ikke hentet rommene. Noen jobbsøkere kan få nytt romnummer når du sletter arbeidsgiveren. Har du skrevet romnummer på intervjukortene, må du sjekke kortene etterpå.';

/**
 * Gir advarselsteksten for slettedialogen når slettingen flytter jobbsøkere
 * til et annet romnummer, og startrommet til arbeidsgiveren for feilteksten.
 * Romfordeling finnes bare på WorkOp-treff, og bare eieren kan slette, så
 * treffgjennomføringen hentes bare da.
 *
 * Rommene i SWR-cachen kan være utdatert, siden treffgjennomføringen ikke
 * revalideres automatisk. Kall `hentRomPåNytt` når slettedialogen åpnes.
 *
 * Tilstandene sjekkes i denne rekkefølgen: en henting som pågår
 * (`henterRom`), deretter feil (advarsel om at romnumrene kan endres), og til
 * slutt kjente rom (advarsel bare når noen faktisk får nytt romnummer).
 * Har arbeidsgiveren registreringer, avviser backend slettingen, og da vises
 * ingen advarsel. Bekreftelsen sender likevel DELETE, og backend avgjør.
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
  const hentes = erWorkOp && erEier;
  const { data, error, isLoading, isValidating, mutate } =
    useTreffgjennomføring(hentes ? rekrutteringstreffId : undefined);
  const [oppfrisker, setOppfrisker] = useState(false);
  const sisteOppfrisking = useRef(0);

  const hentRomPåNytt = useCallback(() => {
    if (!hentes) return;
    const denne = ++sisteOppfrisking.current;
    setOppfrisker(true);
    // SWR legger en feil i `error`. Her trenger vi bare å vite når hentingen er ferdig.
    void mutate()
      .catch(() => undefined)
      .finally(() => {
        if (denne === sisteOppfrisking.current) setOppfrisker(false);
      });
  }, [hentes, mutate]);

  const henterRom = hentes && (oppfrisker || isLoading || isValidating);
  const harFeil = hentes && !henterRom && Boolean(error);
  const startrom = data
    ? lagStartromoppslag(data.arbeidsgiverRekkefølge)
    : undefined;
  return {
    henterRom,
    hentRomPåNytt,
    advarselVedSletting: (
      arbeidsgiverTreffId: string | undefined,
    ): string | undefined => {
      if (henterRom) return undefined;
      if (harFeil) return ukjentRomendringVedSlettingTekst;
      return fårJobbsøkereNyttRomVedSletting(data, arbeidsgiverTreffId)
        ? romendringVedSlettingTekst
        : undefined;
    },
    startromnummer: (
      arbeidsgiverTreffId: string | undefined,
    ): number | undefined =>
      arbeidsgiverTreffId && !harFeil
        ? startrom?.get(arbeidsgiverTreffId)
        : undefined,
  };
};
