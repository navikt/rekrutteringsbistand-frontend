import type { RomnavnDTO } from './romnavn';
import {
  fordelIntervjuerEndepunkt,
  fordelRomEndepunkt,
  flyttJobbsøkerRomEndepunkt,
  interesseEndepunkt,
  intervjufordelingEndepunkt,
  møteoppsettEndepunkt,
  oppmøteEndepunkt,
  romnavnEndepunkt,
  stegEndepunkt,
  vurderingerEndepunkt,
} from './treffgjennomføringEndepunkter';
import {
  TreffgjennomføringSchema,
  type ArbeidsgiverIntervjufordelingDTO,
  type GjeldendeSteg,
  type InteresseDTO,
  type MøteoppsettDTO,
  type TreffgjennomføringDTO,
  type VurderingDTO,
} from './treffgjennomføringSchema';
import { postApi, putApi, putApiUtenRetry } from '@/app/api/fetcher';

/** Alle endringer svarer med hele den oppdaterte treffgjennomføringen. */
const sendEndring = async (
  metode: 'PUT' | 'POST',
  url: string,
  body: Record<string, unknown> = {},
): Promise<TreffgjennomføringDTO> => {
  const send = metode === 'PUT' ? putApi : postApi;
  return TreffgjennomføringSchema.parse(await send(url, body));
};

export const oppdaterOppmøte = (
  rekrutteringstreffId: string,
  personTreffId: string,
  møtt: boolean,
) =>
  sendEndring('PUT', oppmøteEndepunkt(rekrutteringstreffId), {
    personTreffId,
    møtt,
  });

export const settGjeldendeSteg = (
  rekrutteringstreffId: string,
  steg: GjeldendeSteg,
) => sendEndring('PUT', stegEndepunkt(rekrutteringstreffId), { steg });

export const settOppMøteplan = (
  rekrutteringstreffId: string,
  oppsett: MøteoppsettDTO,
) => sendEndring('PUT', møteoppsettEndepunkt(rekrutteringstreffId), oppsett);

export const oppdaterRomplassering = (
  rekrutteringstreffId: string,
  personTreffId: string,
  romnummer: number,
) =>
  sendEndring(
    'PUT',
    flyttJobbsøkerRomEndepunkt(rekrutteringstreffId, personTreffId),
    { romnummer },
  );

export const fordelRom = (rekrutteringstreffId: string) =>
  sendEndring('POST', fordelRomEndepunkt(rekrutteringstreffId));

/**
 * Lagringen erstatter alle navnene. Et nytt forsøk etter et tapt svar kan
 * overskrive navn andre har lagret i mellomtiden, så den sendes bare én gang.
 */
export const lagreRomnavn = async (
  rekrutteringstreffId: string,
  romnavn: RomnavnDTO,
) =>
  TreffgjennomføringSchema.parse(
    await putApiUtenRetry(romnavnEndepunkt(rekrutteringstreffId), romnavn),
  );

export const oppdaterInteresse = (
  rekrutteringstreffId: string,
  interesse: InteresseDTO,
  interessert: boolean,
) =>
  sendEndring('PUT', interesseEndepunkt(rekrutteringstreffId), {
    ...interesse,
    interessert,
  });

export const oppdaterIntervjufordeling = (
  rekrutteringstreffId: string,
  fordeling: ArbeidsgiverIntervjufordelingDTO,
) =>
  sendEndring(
    'PUT',
    intervjufordelingEndepunkt(rekrutteringstreffId),
    fordeling,
  );

export const fordelIntervjuer = (rekrutteringstreffId: string) =>
  sendEndring('POST', fordelIntervjuerEndepunkt(rekrutteringstreffId));

export const oppdaterVurdering = (
  rekrutteringstreffId: string,
  vurdering: VurderingDTO,
) => sendEndring('PUT', vurderingerEndepunkt(rekrutteringstreffId), vurdering);
