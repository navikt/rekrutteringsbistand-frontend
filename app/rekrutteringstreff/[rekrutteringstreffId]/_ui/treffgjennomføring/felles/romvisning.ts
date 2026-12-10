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
 * Før møteoppsettet er lagret, fjerner backend startrommet til en arbeidsgiver
 * som slettes. Personene i rommet fordeles på de andre rommene, og romnumrene
 * over blir ett lavere. Sant når minst én jobbsøker da får et annet romnummer.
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
  return treffgjennomføring.rom.some(
    (rom) => rom.romnummer >= startrom && rom.jobbsøkere.length > 0,
  );
};
