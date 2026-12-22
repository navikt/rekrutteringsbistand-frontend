'use client';

import { getAPIwithSchema } from '@/app/api/fetcher';
import { treffgjennomføringEndepunkt } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringEndepunkter';
import { TreffgjennomføringSchema } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import type { TreffgjennomføringOppdatering } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/treffgjennomføringStegProps';
import { RekbisError } from '@/util/rekbisError';
import { useRef, useState } from 'react';

/**
 * Åpner romnavndialogen og henter rommene på nytt. Lagringen erstatter alle
 * navnene, så skjemaet må starte med navnene andre kan ha lagret i mellomtiden.
 *
 * En feil her stopper bare dialogen. Ingenting er sendt, så resten av steget
 * trenger ikke låses slik `hentBekreftetTilstand` gjør.
 */
export const useRomnavnDialog = (
  rekrutteringstreffId: string,
  brukLagretSvar: TreffgjennomføringOppdatering['brukLagretSvar'],
) => {
  const [åpen, setÅpen] = useState(false);
  const [henter, setHenter] = useState(false);
  const [hentingFeilet, setHentingFeilet] = useState(false);
  const [erHentetEtterFeil, setErHentetEtterFeil] = useState(false);
  const sisteHenting = useRef(0);

  const hent = async (etterFeil: boolean) => {
    const denne = ++sisteHenting.current;
    setHenter(true);
    try {
      const oppdatert = await getAPIwithSchema(TreffgjennomføringSchema)(
        treffgjennomføringEndepunkt(rekrutteringstreffId),
      );
      // Et svar som kommer etter at dialogen er lukket, kan være eldre enn cachen.
      if (denne !== sisteHenting.current) return;
      await brukLagretSvar(oppdatert);
      if (denne !== sisteHenting.current) return;
      setHentingFeilet(false);
      setErHentetEtterFeil(etterFeil);
    } catch (error) {
      RekbisError.ensure(error);
      if (denne !== sisteHenting.current) return;
      setHentingFeilet(true);
    }
    setHenter(false);
  };

  return {
    åpen,
    henter,
    hentingFeilet,
    erHentetEtterFeil,
    åpne: () => {
      setÅpen(true);
      setHentingFeilet(false);
      setErHentetEtterFeil(false);
      void hent(false);
    },
    hentPåNytt: () => void hent(true),
    lukk: () => {
      sisteHenting.current++;
      setÅpen(false);
      setHenter(false);
    },
  };
};
