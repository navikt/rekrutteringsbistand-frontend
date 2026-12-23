import { treffgjennomføringEndepunkt } from './treffgjennomføringEndepunkter';
import { TreffgjennomføringSchema } from './treffgjennomføringSchema';
import { getAPI } from '@/app/api/fetcher';
import { useSWRGet } from '@/app/api/useSWRGet';

/**
 * Henter gjennomføringen på nytt og kaster hvis svaret er ufullstendig.
 * `getAPIwithSchema` logger bare valideringsfeil og gir fra seg svaret likevel.
 */
export const hentTreffgjennomføring = async (rekrutteringstreffId: string) =>
  TreffgjennomføringSchema.parse(
    await getAPI(treffgjennomføringEndepunkt(rekrutteringstreffId)),
  );

export const useTreffgjennomføring = (
  rekrutteringstreffId: string | undefined,
) =>
  useSWRGet(
    rekrutteringstreffId
      ? treffgjennomføringEndepunkt(rekrutteringstreffId)
      : null,
    TreffgjennomføringSchema,
  );
