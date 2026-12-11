import { beskrivRegistreringer } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/beskrivRegistreringer';
import { romvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import { RekbisError } from '@/util/rekbisError';
import { z } from 'zod';

export const generellSlettesperretekst =
  'Arbeidsgiveren har deltakere i startrommet eller registreringer i treffgjennomføringen. Flytt deltakerne fra rommet der arbeidsgiveren starter til andre rom, og fjern registreringene før du sletter arbeidsgiveren.';

export const ukjentSlettefeiltekst =
  'Kunne ikke slette arbeidsgiveren. Prøv igjen senere.';

const antall = z.number().int().nonnegative();

/** Detaljene backend sender i 409-svaret når arbeidsgiveren ikke kan slettes. */
const SlettesperreSchema = z.object({
  title: z.literal('ArbeidsgiverKanIkkeSlettesException'),
  personerIRom: antall,
  interesser: antall,
  intervjufordelinger: antall,
  vurderinger: antall,
});

type Slettesperre = z.infer<typeof SlettesperreSchema>;

const lesSlettesperre = (details: string): Slettesperre | undefined => {
  try {
    const resultat = SlettesperreSchema.safeParse(JSON.parse(details));
    return resultat.success ? resultat.data : undefined;
  } catch {
    return undefined;
  }
};

const somListe = (deler: string[]): string =>
  deler.length <= 1
    ? deler.join('')
    : `${deler.slice(0, -1).join(', ')} og ${deler[deler.length - 1]}`;

const beskrivSperre = (
  sperre: Slettesperre,
  startromnummer: number | undefined,
): string | undefined => {
  const setninger: string[] = [];
  const handlinger: string[] = [];

  const { personerIRom } = sperre;
  if (personerIRom > 0) {
    const rommet =
      startromnummer === undefined
        ? 'rommet der arbeidsgiveren starter'
        : `${romvisning(startromnummer)}, der arbeidsgiveren starter`;
    setninger.push(
      personerIRom === 1
        ? `1 jobbsøker sitter i ${rommet}.`
        : `${personerIRom} jobbsøkere sitter i ${rommet}.`,
    );
    handlinger.push(
      personerIRom === 1
        ? 'flytt jobbsøkeren til et annet rom under Rom og rotasjon'
        : 'flytt jobbsøkerne til andre rom under Rom og rotasjon',
    );
  }

  const registreringer = beskrivRegistreringer(sperre);
  if (registreringer.length > 0) {
    const antallRegistreringer =
      sperre.interesser + sperre.intervjufordelinger + sperre.vurderinger;
    setninger.push(`Arbeidsgiveren har ${somListe(registreringer)}.`);
    handlinger.push(
      antallRegistreringer === 1
        ? 'fjern registreringen'
        : 'fjern registreringene',
    );
  }

  if (setninger.length === 0) return undefined;
  const handling = handlinger.join(', og ');
  return `${setninger.join(' ')} ${handling[0].toUpperCase()}${handling.slice(1)} før du sletter arbeidsgiveren.`;
};

/**
 * Feilteksten i slettedialogen. Ved 409 med detaljer nevnes bare det som
 * stopper slettingen. Uten detaljer, for eksempel fra en eldre backend,
 * brukes den generelle teksten.
 */
export const lagSlettArbeidsgiverFeilmelding = (
  error: unknown,
  startromnummer?: number,
): string => {
  const feil = RekbisError.ensure(error);
  if (feil.statuskode !== 409) return ukjentSlettefeiltekst;
  const sperre = lesSlettesperre(feil.details);
  return (
    (sperre && beskrivSperre(sperre, startromnummer)) ??
    generellSlettesperretekst
  );
};
