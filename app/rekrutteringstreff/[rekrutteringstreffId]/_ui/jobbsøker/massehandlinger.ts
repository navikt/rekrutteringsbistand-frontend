import { ValgtJobbsøker } from './JobbsøkerValgContext';
import {
  erValgbarJobbsøker,
  kanInviteresEllerSlettes,
} from './erValgbarJobbsøker';
import { hentValgteJobbsøkere } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/hentValgteJobbsøkere';

export type Massehandling = 'inviter' | 'status' | 'slett';
export type MassehandlingJobbsøker = ValgtJobbsøker & {
  tilgjengelig: boolean;
};

export const kanUtføreMassehandling = (
  handling: Massehandling,
  jobbsøker: MassehandlingJobbsøker,
) =>
  jobbsøker.tilgjengelig &&
  erValgbarJobbsøker(jobbsøker) &&
  (handling === 'status' || kanInviteresEllerSlettes(jobbsøker));

export async function oppdaterMasseutvalg(
  treffId: string,
  valgte: readonly ValgtJobbsøker[],
): Promise<MassehandlingJobbsøker[]> {
  const oppdaterte = await hentValgteJobbsøkere(
    treffId,
    valgte.map((j) => j.personTreffId),
  );
  const perId = new Map(oppdaterte.map((j) => [j.personTreffId, j]));
  return valgte.map((valgt) => {
    const oppdatert = perId.get(valgt.personTreffId);
    return oppdatert
      ? {
          ...oppdatert,
          fornavn: oppdatert.fornavn ?? '',
          etternavn: oppdatert.etternavn ?? '',
          tilgjengelig: true,
        }
      : { ...valgt, tilgjengelig: false };
  });
}

export const jobbsøkerNavn = (jobbsøker: ValgtJobbsøker) =>
  `${jobbsøker.fornavn} ${jobbsøker.etternavn}`.trim() || 'Jobbsøker uten navn';

export const utelattBegrunnelse = (jobbsøker: MassehandlingJobbsøker) =>
  jobbsøker.tilgjengelig
    ? 'Utelatt: er allerede invitert eller har deltatt.'
    : 'Utelatt: er ikke lenger tilgjengelig på treffet.';
