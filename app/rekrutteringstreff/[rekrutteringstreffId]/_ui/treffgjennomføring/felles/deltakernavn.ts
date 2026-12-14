import type { TreffgjennomføringDTO } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';

type Deltakernummergrunnlag = Pick<TreffgjennomføringDTO, 'deltakernummer'>;

export const lagDeltakernummeroppslag = (
  treffgjennomføring: Deltakernummergrunnlag,
) =>
  new Map(
    treffgjennomføring.deltakernummer.map(
      ({ personTreffId, deltakernummer }) => [personTreffId, deltakernummer],
    ),
  );

export const sammenlignDeltakernummer = (
  første: number | undefined,
  andre: number | undefined,
) => (første ?? Number.MAX_SAFE_INTEGER) - (andre ?? Number.MAX_SAFE_INTEGER);

export const formaterDeltakernavn = (
  fornavn: string | null | undefined,
  etternavn: string | null | undefined,
  fallback = '',
): string => {
  if (fornavn && etternavn) return `${fornavn} ${etternavn}`;
  return fornavn || etternavn || fallback;
};

interface DeltakerMedNavn {
  personTreffId: string;
  fornavn: string | null;
  etternavn: string | null;
}

export const lagNavnvisning = (treffgjennomføring: Deltakernummergrunnlag) => {
  const nummerPerPerson = lagDeltakernummeroppslag(treffgjennomføring);

  return (deltaker: DeltakerMedNavn, fallback = ''): string => {
    const navn = formaterDeltakernavn(
      deltaker.fornavn,
      deltaker.etternavn,
      fallback,
    );
    const nummer = nummerPerPerson.get(deltaker.personTreffId);
    return nummer === undefined ? navn : `${nummer}. ${navn}`;
  };
};

export type Navnvisning = ReturnType<typeof lagNavnvisning>;

export const lagJobbsøkeroppslag = (
  jobbsøkere: DeltakerMedNavn[],
  treffgjennomføring: Deltakernummergrunnlag,
) => {
  const jobbsøkerePerId = new Map(
    jobbsøkere.map((jobbsøker) => [jobbsøker.personTreffId, jobbsøker]),
  );
  const visNavn = lagNavnvisning(treffgjennomføring);

  return {
    navnPåJobbsøker: (personTreffId: string) => {
      const jobbsøker = jobbsøkerePerId.get(personTreffId);
      return jobbsøker ? visNavn(jobbsøker, personTreffId) : 'Ukjent jobbsøker';
    },
  };
};
