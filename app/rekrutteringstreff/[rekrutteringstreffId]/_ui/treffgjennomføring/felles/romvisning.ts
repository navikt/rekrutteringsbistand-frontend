import {
  harRegistreringer,
  tellRegistreringerForArbeidsgiver,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
import type {
  ArbeidsgiverRotasjonDTO,
  RomDTO,
  TreffgjennomføringDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { erMøteoppsettLagret } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/navigasjon/treffgjennomføringSteg';

/**
 * Slik vises et rom overalt i treffgjennomføringen. Samlet her slik at bare
 * denne funksjonen må endres hvis rommene senere får egne navn.
 */
export const romvisning = (romnummer: number): string => `Rom ${romnummer}`;

export const lagRomoppslag = (rom: RomDTO[]): Map<string, number> =>
  new Map(
    rom.flatMap(({ romnummer, jobbsøkere }) =>
      jobbsøkere.map((personTreffId) => [personTreffId, romnummer] as const),
    ),
  );

export const lagStartromoppslag = (
  arbeidsgiverRekkefølge: ArbeidsgiverRotasjonDTO[],
): Map<string, number> =>
  new Map(
    arbeidsgiverRekkefølge.map(
      ({ arbeidsgiverTreffId, førsteRomnummer }) =>
        [arbeidsgiverTreffId, førsteRomnummer] as const,
    ),
  );

/** Ved likt antall vinner laveste romnummer, som i backend. */
const romMedFærrest = (rom: { romnummer: number; jobbsøkere: string[] }[]) =>
  rom.reduce((minst, neste) =>
    neste.jobbsøkere.length < minst.jobbsøkere.length ? neste : minst,
  );

/** Må gi samme romfordeling som backend når en arbeidsgiver slettes. */
const romnumreEtterSletting = (
  treffgjennomføring: TreffgjennomføringDTO,
  startrom: number,
): Map<string, number> => {
  const jobbsøkereFraStartrommet = new Set(
    treffgjennomføring.rom.find((rom) => rom.romnummer === startrom)
      ?.jobbsøkere ?? [],
  );
  const gjenværendeRom = treffgjennomføring.rom
    .filter((rom) => rom.romnummer !== startrom)
    .map((rom) => ({
      romnummer: rom.romnummer > startrom ? rom.romnummer - 1 : rom.romnummer,
      jobbsøkere: [...rom.jobbsøkere],
    }));
  if (jobbsøkereFraStartrommet.size === 0) return lagRomoppslag(gjenværendeRom);

  const antallRom = Math.max(treffgjennomføring.antallRom - 1, 1);
  const nyeRom = Array.from({ length: antallRom }, (_, indeks) => ({
    romnummer: indeks + 1,
    jobbsøkere: [
      ...(gjenværendeRom.find((rom) => rom.romnummer === indeks + 1)
        ?.jobbsøkere ?? []),
    ],
  }));
  gjenværendeRom
    .filter((rom) => rom.romnummer > antallRom)
    .flatMap((rom) => rom.jobbsøkere)
    .forEach((person) => romMedFærrest(nyeRom).jobbsøkere.push(person));

  const fremmøtte = new Set(treffgjennomføring.oppmøte);
  const plassert = new Set<string>();
  nyeRom.forEach((rom) => {
    rom.jobbsøkere = rom.jobbsøkere.filter((person) => {
      if (!fremmøtte.has(person) || plassert.has(person)) return false;
      plassert.add(person);
      return true;
    });
  });
  treffgjennomføring.oppmøte
    .filter((person) => !plassert.has(person))
    .forEach((person) => romMedFærrest(nyeRom).jobbsøkere.push(person));
  return lagRomoppslag(nyeRom);
};

/** Sann bare når slettingen går gjennom og minst én jobbsøker får nytt romnummer. */
export const fårJobbsøkereNyttRomVedSletting = (
  treffgjennomføring: TreffgjennomføringDTO | undefined,
  arbeidsgiverTreffId: string | undefined,
): boolean => {
  if (!treffgjennomføring || !arbeidsgiverTreffId) return false;
  const startrom = treffgjennomføring.arbeidsgiverRekkefølge.find(
    (rad) => rad.arbeidsgiverTreffId === arbeidsgiverTreffId,
  )?.førsteRomnummer;
  if (startrom === undefined) return false;
  const personerIStartrommet =
    treffgjennomføring.rom.find((rom) => rom.romnummer === startrom)?.jobbsøkere
      .length ?? 0;
  if (erMøteoppsettLagret(treffgjennomføring) && personerIStartrommet > 0)
    return false;
  if (
    harRegistreringer(
      tellRegistreringerForArbeidsgiver(
        treffgjennomføring,
        arbeidsgiverTreffId,
      ),
    )
  )
    return false;
  const etter = romnumreEtterSletting(treffgjennomføring, startrom);
  return [...lagRomoppslag(treffgjennomføring.rom)].some(
    ([person, romnummer]) => etter.get(person) !== romnummer,
  );
};
