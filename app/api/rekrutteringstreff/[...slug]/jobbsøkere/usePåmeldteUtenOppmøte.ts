'use client';

import {
  type GjennomføringsjobbsøkerDTO,
  hentJobbsøkersideForGjennomføring,
  JOBBSØKERE_PER_SIDE,
} from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/hentJobbsøkersideForGjennomføring';
import { useGjennomføringJobbsøkereEndepunkt } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useGjennomføringJobbsøkereEndepunkt';
import { JobbsøkerStatus } from '@/app/rekrutteringstreff/_types/constants';
// eslint-disable-next-line no-restricted-imports -- Samler flere søkesider i én cache.
import useSWR from 'swr';

/** Status SVART_JA betyr påmeldt. De som har møtt opp, har fått status MØTT_OPP eller FÅTT_JOBB. */
const PÅMELDT_UTEN_OPPMØTE = [JobbsøkerStatus.SVART_JA];

const hentPåmeldteUtenOppmøte = async (endpoint: string) => {
  const hentSide = (side: number) =>
    hentJobbsøkersideForGjennomføring(endpoint, {
      side,
      antallPerSide: JOBBSØKERE_PER_SIDE,
      status: PÅMELDT_UTEN_OPPMØTE,
    });

  const førsteSide = await hentSide(1);
  const antallSider = Math.ceil(førsteSide.totalt / JOBBSØKERE_PER_SIDE);
  const jobbsøkere = new Map<string, GjennomføringsjobbsøkerDTO>();

  for (let side = 1; side <= antallSider; side++) {
    const sideData = side === 1 ? førsteSide : await hentSide(side);
    if (sideData.side !== side || sideData.totalt !== førsteSide.totalt) {
      throw new Error(
        'Jobbsøkerlisten endret seg under henting. Hent på nytt.',
      );
    }
    for (const jobbsøker of sideData.jobbsøkere) {
      jobbsøkere.set(jobbsøker.personTreffId, jobbsøker);
    }
  }

  if (jobbsøkere.size !== førsteSide.totalt) {
    throw new Error('Jobbsøkerlisten er ufullstendig. Hent på nytt.');
  }

  return Array.from(jobbsøkere.values());
};

/** Jobbsøkere som har svart ja, men ikke er registrert som fremmøtt. Send `undefined` for å la være å hente. */
export const usePåmeldteUtenOppmøte = (id?: string) => {
  const endpoint = useGjennomføringJobbsøkereEndepunkt(id);
  const cacheKey = endpoint ? [endpoint, 'påmeldt-uten-oppmøte'] : null;

  return useSWR(cacheKey, ([url]) => hentPåmeldteUtenOppmøte(url), {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};
