'use client';

import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import type { TreffgjennomføringOppdatering } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/treffgjennomføringStegProps';
import { RekbisError } from '@/util/rekbisError';
import { useState } from 'react';

interface Meldinger {
  lagret: string;
  feil: string;
}

/**
 * Én lagring om gangen. Svaret fra serveren tas i bruk direkte. Feiler
 * lagringen, hentes bekreftet tilstand før feilmeldingen vises. Statusen viser
 * feil med en gang, også mens hentingen venter på «Hent på nytt».
 */
export const useBekreftetLagring = (
  oppdatering: TreffgjennomføringOppdatering,
) => {
  const [lagrer, setLagrer] = useState(false);
  const [feil, setFeil] = useState<string | null>(null);
  const [venterPåBekreftetTilstand, setVenterPåBekreftetTilstand] =
    useState(false);
  const [statusmelding, setStatusmelding] = useState<string | null>(null);

  /** Gir true når endringen er bekreftet lagret. */
  const utfør = async (
    lagreTilServer: () => Promise<TreffgjennomføringDTO>,
    meldinger: Meldinger,
    /** Fjerner en optimistisk visning når svaret eller feilen er kommet. */
    forkastOptimistisk?: () => void,
  ): Promise<boolean> => {
    setFeil(null);
    setStatusmelding(null);
    setLagrer(true);
    try {
      await oppdatering.brukLagretSvar(await lagreTilServer());
      setStatusmelding(meldinger.lagret);
      forkastOptimistisk?.();
      return true;
    } catch (error) {
      RekbisError.ensure(error);
      forkastOptimistisk?.();
      setVenterPåBekreftetTilstand(true);
      await oppdatering.hentBekreftetTilstand();
      setFeil(meldinger.feil);
      return false;
    } finally {
      setVenterPåBekreftetTilstand(false);
      setLagrer(false);
    }
  };

  return {
    lagrer,
    feil,
    harFeil: venterPåBekreftetTilstand || feil !== null,
    statusmelding,
    utfør,
    nullstillFeil: () => setFeil(null),
  };
};
