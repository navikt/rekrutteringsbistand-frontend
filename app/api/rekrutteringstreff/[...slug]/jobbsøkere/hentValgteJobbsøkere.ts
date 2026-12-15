import {
  JobbsøkerSøkResponsSchema,
  type JobbsøkerSøkTreffDTO,
} from './useJobbsøkerSøk';
import { RekrutteringstreffAPI } from '@/app/api/api-routes';
import { postApiWithSchema } from '@/app/api/fetcher';

export async function hentValgteJobbsøkere(
  rekrutteringstreffId: string,
  personTreffIder: readonly string[],
): Promise<JobbsøkerSøkTreffDTO[]> {
  const mangler = new Set(personTreffIder);
  const funnet = new Map<string, JobbsøkerSøkTreffDTO>();
  const søk = postApiWithSchema(JobbsøkerSøkResponsSchema);
  let side = 1;
  let totalt: number | undefined;

  while (mangler.size > 0) {
    const respons = await søk({
      url: `${RekrutteringstreffAPI.internUrl}/${rekrutteringstreffId}/jobbsoker/sok`,
      body: { side, antallPerSide: 100, sortering: 'navn', retning: 'asc' },
    });
    if (
      respons.side !== side ||
      (totalt !== undefined && respons.totalt !== totalt)
    ) {
      throw new Error('Jobbsøkerlisten ble endret under utvalgskontrollen.');
    }
    totalt = respons.totalt;
    for (const jobbsøker of respons.jobbsøkere) {
      if (mangler.delete(jobbsøker.personTreffId)) {
        funnet.set(jobbsøker.personTreffId, jobbsøker);
      }
    }
    if (side * 100 >= respons.totalt) break;
    side++;
  }

  return [...funnet.values()];
}
