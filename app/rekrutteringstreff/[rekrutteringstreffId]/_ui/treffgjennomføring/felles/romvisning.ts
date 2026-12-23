import {
  harRegistreringer,
  tellRegistreringerForArbeidsgiver,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
import { romnavn } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/romnavn';
import type {
  ArbeidsgiverRotasjonDTO,
  RomDTO,
  TreffgjennomføringDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { erMøteoppsettLagret } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/navigasjon/treffgjennomføringSteg';

export type Romvisning = (romnummer: number) => string;

/**
 * Slik vises et rom overalt i treffgjennomføringen: eget navn når rommet har
 * det, ellers «Rom N». Romnummeret er fortsatt nøkkelen til rommet.
 */
export const lagRomvisning = (rom: RomDTO[]): Romvisning => {
  const navn = new Map(rom.map(({ romnummer, navn }) => [romnummer, navn]));
  return (romnummer) => romnavn({ romnummer, navn: navn.get(romnummer) });
};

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
const romMedFærrest = (rom: RomDTO[]) =>
  rom.reduce((minst, neste) =>
    neste.jobbsøkere.length < minst.jobbsøkere.length ? neste : minst,
  );

/** Må gi samme romfordeling og romnavn som backend når en arbeidsgiver slettes. */
const romEtterSletting = (
  treffgjennomføring: TreffgjennomføringDTO,
  startrom: number,
): RomDTO[] => {
  const jobbsøkereFraStartrommet = new Set(
    treffgjennomføring.rom.find((rom) => rom.romnummer === startrom)
      ?.jobbsøkere ?? [],
  );
  const gjenværendeRom = treffgjennomføring.rom
    .filter((rom) => rom.romnummer !== startrom)
    .map((rom) => ({
      ...rom,
      romnummer: rom.romnummer > startrom ? rom.romnummer - 1 : rom.romnummer,
      jobbsøkere: [...rom.jobbsøkere],
    }));
  if (jobbsøkereFraStartrommet.size === 0) return gjenværendeRom;

  const antallRom = Math.max(treffgjennomføring.antallRom - 1, 1);
  const nyeRom: RomDTO[] = Array.from(
    { length: antallRom },
    (_, indeks) =>
      gjenværendeRom.find((rom) => rom.romnummer === indeks + 1) ?? {
        romnummer: indeks + 1,
        jobbsøkere: [],
      },
  );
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
  return nyeRom;
};

/**
 * Sann bare når slettingen går gjennom og rommet til minst én jobbsøker vises
 * annerledes etterpå. Et rom med eget navn vises likt selv om nummeret endres.
 */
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
  const romEtter = romEtterSletting(treffgjennomføring, startrom);
  const visFør = lagRomvisning(treffgjennomføring.rom);
  const visEtter = lagRomvisning(romEtter);
  const romnummerEtter = lagRomoppslag(romEtter);
  return [...lagRomoppslag(treffgjennomføring.rom)].some(
    ([person, romnummer]) => {
      const nyttRomnummer = romnummerEtter.get(person);
      return (
        nyttRomnummer === undefined ||
        visEtter(nyttRomnummer) !== visFør(romnummer)
      );
    },
  );
};
