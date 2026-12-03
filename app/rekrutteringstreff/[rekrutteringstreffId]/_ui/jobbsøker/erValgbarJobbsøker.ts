import { JobbsøkerSøkTreffDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkerSøk';
import {
  JobbsøkerStatus,
  RekrutteringstreffStatus,
} from '@/app/rekrutteringstreff/_types/constants';

export const erValgbarJobbsøker = (
  jobbsøker: Pick<JobbsøkerSøkTreffDTO, 'status'>,
) => jobbsøker.status !== JobbsøkerStatus.SLETTET;

export const kanInviteresEllerSlettes = (
  jobbsøker: Pick<JobbsøkerSøkTreffDTO, 'status'>,
) => jobbsøker.status === JobbsøkerStatus.LAGT_TIL;

export const kanBrukeMassehandlinger = (status: string | undefined) =>
  status === RekrutteringstreffStatus.UTKAST ||
  status === RekrutteringstreffStatus.PUBLISERT;
