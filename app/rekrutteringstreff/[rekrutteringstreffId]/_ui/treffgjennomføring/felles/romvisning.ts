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
 * arbeidsgiveren med startrommet `startrom`. Etter at møteoppsettet er lagret,
 * er startrommet alltid tomt, så da blir det bare ny nummerering.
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

/**
 * Backend fjerner startrommet til en arbeidsgiver som slettes, og rommene over
 * får ett lavere nummer. Det gjelder også etter at møteoppsettet er lagret.
 * Sant når minst én jobbsøker da får et annet romnummer enn før.
 *
 * Ingen jobbsøker bytter rom når backend avviser slettingen (409), så da gir
 * funksjonen usann og dialogen viser feilen i stedet for advarselen. Backend
 * avviser når arbeidsgiveren har registreringer (interesser,
 * intervjufordelinger eller vurderinger), og etter lagret møteoppsett også når
 * det sitter jobbsøkere i startrommet. Det er fortsatt backend som avgjør
 * slettingen.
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
  const etter = romnumreEtterSletting(treffgjennomføring, startrom);
  return [...lagRomoppslag(treffgjennomføring.rom)].some(
    ([person, romnummer]) => etter.get(person) !== romnummer,
  );
};
