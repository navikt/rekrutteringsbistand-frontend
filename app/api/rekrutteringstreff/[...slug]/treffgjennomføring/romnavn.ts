import { z } from 'zod';

export const ROMNAVN_MAKS_LENGDE = 30;

interface RomMedNavn {
  romnummer: number;
  navn?: string | null;
}

const standardnavn = (romnummer: number) => `Rom ${romnummer}`;

/** Navnet rommet vises med. */
export const romnavn = ({ romnummer, navn }: RomMedNavn): string =>
  navn ?? standardnavn(romnummer);

const sammenlignbartNavn = (rom: RomMedNavn) => romnavn(rom).toLowerCase();

/** Rom som vises likt som minst ett annet rom, uten forskjell på store og små bokstaver. */
export const romMedLiktNavn = <Rom extends RomMedNavn>(rom: Rom[]): Rom[] =>
  rom.filter(
    (ettRom) =>
      rom.filter(
        (annetRom) =>
          sammenlignbartNavn(annetRom) === sammenlignbartNavn(ettRom),
      ).length > 1,
  );

const NavnSchema = z
  .string()
  // NFC gir «å» samme form enten den er skrevet som ett tegn eller som «a» med løst ringtegn.
  .normalize('NFC')
  // Gjentatte og harde mellomrom vises som ett vanlig mellomrom, så de lagres også slik.
  .overwrite((navn) => navn.replace(/\p{Zs}+/gu, ' '))
  .trim()
  .max(
    ROMNAVN_MAKS_LENGDE,
    `Romnavnet kan ha maks ${ROMNAVN_MAKS_LENGDE} tegn.`,
  )
  .refine((navn) => !/[\p{Cc}\u2028\u2029]/u.test(navn), {
    error: 'Romnavnet kan ikke ha linjeskift eller andre kontrolltegn.',
  })
  .transform((navn) => navn || null)
  .nullable();

/** Samme regler som backend har for romnavn. */
export const RomnavnSchema = z.object({
  romnavn: z
    .array(
      z
        .object({ romnummer: z.number().int().min(1), navn: NavnSchema })
        .transform(({ romnummer, navn }) => ({
          romnummer,
          // Rommets eget standardnavn lagres ikke, slik at det følger nummeret.
          navn:
            navn?.toLowerCase() === standardnavn(romnummer).toLowerCase()
              ? null
              : navn,
        })),
    )
    .superRefine((rom, ctx) => {
      const like = new Set(romMedLiktNavn(rom));
      rom.forEach((ettRom, indeks) => {
        // Feilen hører til feltet med egen tekst, ikke rommet med standardnavn.
        if (ettRom.navn === null || !like.has(ettRom)) return;
        ctx.addIssue({
          code: 'custom',
          path: [indeks, 'navn'],
          message: `Et annet rom vises allerede som «${ettRom.navn}». Velg et annet navn.`,
        });
      });
    }),
});

export type RomnavnDTO = z.infer<typeof RomnavnSchema>;
