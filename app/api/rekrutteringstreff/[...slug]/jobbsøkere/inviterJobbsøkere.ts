import { RekrutteringstreffAPI } from '@/app/api/api-routes';
import { postApiUtenRetry } from '@/app/api/fetcher';
import { postMock } from '@/mocks/mockUtils';
import { logger } from '@navikt/next-logger';
import { HttpResponse } from 'msw';

const rekrutteringstreffInviterJobbsøkereEndepunkt = (
  rekrutteringstreffId: string,
) =>
  `${RekrutteringstreffAPI.internUrl}/${rekrutteringstreffId}/jobbsoker/inviter`;

export const inviterJobbsøkere = async (
  rekrutteringstreffId: string,
  personTreffIder: string[],
): Promise<void> => {
  try {
    await postApiUtenRetry(
      rekrutteringstreffInviterJobbsøkereEndepunkt(rekrutteringstreffId),
      {
        personTreffIder,
      },
    );
  } catch (error) {
    logger.error(
      error,
      `Feil ved invitasjon av ${personTreffIder.length} jobbsøkere til rekrutteringstreff ${rekrutteringstreffId}`,
    );
    throw error;
  }
};

export const inviterJobbsøkereMSWHandler = postMock(
  `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/jobbsoker/inviter`,
  () => HttpResponse.json({}),
);
