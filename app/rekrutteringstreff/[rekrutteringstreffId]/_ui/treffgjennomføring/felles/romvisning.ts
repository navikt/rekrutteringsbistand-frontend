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

/** Romnummeret til hver jobbsøker, uavhengig av hvilken side i listen de står på. */
export const lagRomoppslag = (rom: RomDTO[]): Map<string, number> =>
  new Map(
    rom.flatMap(({ romnummer, jobbsøkere }) =>
      jobbsøkere.map((personTreffId) => [personTreffId, romnummer] as const),
    ),
  );

/** Startrommet til hver arbeidsgiver. Tomt før rotasjonen finnes. */
export const lagStartromoppslag = (
  arbeidsgiverRekkefølge: ArbeidsgiverRotasjonDTO[],
): Map<string, number> =>
  new Map(
    arbeidsgiverRekkefølge.map(
      ({ arbeidsgiverTreffId, førsteRomnummer }) =>
        [arbeidsgiverTreffId, førsteRomnummer] as const,
    ),
  );

/**
 * Rommet med færrest personer. Ved likt antall vinner laveste romnummer, slik
 * som `minBy` i backendens `Romfordeler`.
 */
const romMedFærrest = (rom: { romnummer: number; jobbsøkere: string[] }[]) =>
  rom.reduce((minst, neste) =>
    neste.jobbsøkere.length < minst.jobbsøkere.length ? neste : minst,
  );

/**
 * Romnummeret til hver fremmøtt jobbsøker etter at backend har slettet
 * arbeidsgiveren med startrommet `startrom` før møteoppsettet er lagret.
 * Speiler `MøteplanRepository.fjernArbeidsgiverOgKompakter` og
 * `Møteplansynk.plasserFremmøtteUtenRom`: startrommet fjernes, rommene over får
 * ett lavere nummer, og personene som mistet rommet legges én om gangen i
 * rommet med færrest, i samme rekkefølge som `oppmøte`.
 *
 * `oppmøte` i DTO-en kommer fra samme spørring som backend bruker når den
 * plasserer (`OppmøteRepository.hentFremmøtteJobbsøkere`, sortert etter
 * deltakernummer med manglende nummer sist og deretter intern id), så
 * rekkefølgen er kjent også når deltakernummer mangler.
 */
const romnumreEtterSletting = (
  treffgjennomføring: TreffgjennomføringDTO,
  startrom: number,
): Map<string, number> => {
  const fordrevne = new Set(
    treffgjennomføring.rom.find((rom) => rom.romnummer === startrom)
      ?.jobbsøkere ?? [],
  );
  const kompaktert = treffgjennomføring.rom
    .filter((rom) => rom.romnummer !== startrom)
    .map((rom) => ({
      romnummer: rom.romnummer > startrom ? rom.romnummer - 1 : rom.romnummer,
      jobbsøkere: [...rom.jobbsøkere],
    }));
  if (fordrevne.size === 0) return lagRomoppslag(kompaktert);

  const antallRom = Math.max(treffgjennomføring.antallRom - 1, 1);
  const beholdt = Array.from({ length: antallRom }, (_, indeks) => ({
    romnummer: indeks + 1,
    jobbsøkere: [
      ...(kompaktert.find((rom) => rom.romnummer === indeks + 1)?.jobbsøkere ??
        []),
    ],
  }));
  kompaktert
    .filter((rom) => rom.romnummer > antallRom)
    .flatMap((rom) => rom.jobbsøkere)
    .forEach((person) => romMedFærrest(beholdt).jobbsøkere.push(person));

  const fremmøtte = new Set(treffgjennomføring.oppmøte);
  const plassert = new Set<string>();
  beholdt.forEach((rom) => {
    rom.jobbsøkere = rom.jobbsøkere.filter((person) => {
      if (!fremmøtte.has(person) || plassert.has(person)) return false;
      plassert.add(person);
      return true;
    });
  });
  treffgjennomføring.oppmøte
    .filter((person) => !plassert.has(person))
    .forEach((person) => romMedFærrest(beholdt).jobbsøkere.push(person));
  return lagRomoppslag(beholdt);
};

/**
 * Før møteoppsettet er lagret, fjerner backend startrommet til en arbeidsgiver
 * som slettes. Sant når minst én jobbsøker da får et annet romnummer enn før.
 */
export const fårJobbsøkereNyttRomVedSletting = (
  treffgjennomføring: TreffgjennomføringDTO | undefined,
  arbeidsgiverTreffId: string | undefined,
): boolean => {
  if (
    !treffgjennomføring ||
    !arbeidsgiverTreffId ||
    erMøteoppsettLagret(treffgjennomføring)
  )
    return false;
  const startrom = treffgjennomføring.arbeidsgiverRekkefølge.find(
    (rad) => rad.arbeidsgiverTreffId === arbeidsgiverTreffId,
  )?.førsteRomnummer;
  if (startrom === undefined) return false;
  const etter = romnumreEtterSletting(treffgjennomføring, startrom);
  return [...lagRomoppslag(treffgjennomføring.rom)].some(
    ([person, romnummer]) => etter.get(person) !== romnummer,
  );
};
