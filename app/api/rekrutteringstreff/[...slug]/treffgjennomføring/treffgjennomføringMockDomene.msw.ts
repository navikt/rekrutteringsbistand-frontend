/**
 * Mock-domene for treffgjennomføring — speiler backend-regler.
 *  TODO: Vurder om denne bør tas bort etter produksjonssetting, siden filen er
 * tung å vedlikholde, men veldiug nyttig under utvikling, spesielt før deploy av backend.
 *
 * Hver funksjon speiler en regel som eies av backend. Endrer du regelen i
 * backend, må du endre den her også — ellers fortsetter testene å kjøre mot den
 * gamle regelen uten at noe feiler:
 *
 * | Her                       | Backend (rekrutteringstreff-api)              |
 * | ------------------------- | --------------------------------------------- |
 * | fordelIntervjuerForenklet | matching/Intervjufordeler.fordel               |
 * | oppdaterRomEtterOppmøte   | møteplan/Romfordeler.oppdaterEtterOppmøte      |
 * | startRomfordeling         | jobbsoker/oppmøte/OppmøteService               |
 * | fjernRomVedSletting       | arbeidsgiver/ArbeidsgiverService (sletting)    |
 * | lagArbeidsgiverRotasjon   | møteplan/MøteplanService.opprettMøteplan       |
 * | toggleOppmøte             | jobbsoker/oppmøte/OppmøteService               |
 * | tildelDeltakernummer      | jobbsoker/oppmøte/OppmøteRepository            |
 * | frigiDeltakernummer       | jobbsoker/oppmøte/OppmøteRepository            |
 * | sorterEtterDeltakernummer | ORDER BY i Oppmøte- og MøteplanRepository     |
 * | lagRegistreringshint      | treffgjennomføring/Registreringer.lagHint      |
 */
import type { Treffgjennomføringsregistreringer } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
import type {
  ArbeidsgiverIntervjufordelingDTO,
  ArbeidsgiverRotasjonDTO,
  DeltakernummerDTO,
  RomDTO,
  TreffgjennomføringDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { sammenlignDeltakernummer } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';

/** Ryddehintet i 409-svarene. Skjermbildene viser egne tekster. */
export const lagRegistreringshint = (
  registreringer: Treffgjennomføringsregistreringer,
  personerIRom = 0,
): string => {
  const handlinger: string[] = [];
  if (personerIRom > 0)
    handlinger.push('flytt personene ut av arbeidsgiverens rom');
  if (registreringer.interesser > 0)
    handlinger.push('fjern registrerte interesser');
  if (registreringer.intervjufordelinger > 0)
    handlinger.push('fjern registrerte intervjufordelinger');
  if (registreringer.vurderinger > 0)
    handlinger.push('nullstill registrerte vurderinger');
  const hint = handlinger.join(' og ');
  return hint ? `${hint[0].toUpperCase()}${hint.slice(1)} først.` : '';
};

export const fordelJobbsøkerePåRom = (
  personTreffIder: string[],
  antallRom: number,
): RomDTO[] => {
  if (antallRom <= 0) return [];

  return Array.from({ length: antallRom }, (_, romindeks) => ({
    romnummer: romindeks + 1,
    navn: null,
    jobbsøkere: personTreffIder.filter(
      (_, personindeks) => personindeks % antallRom === romindeks,
    ),
  }));
};

export const fordelIntervjuerForenklet = (
  treffgjennomføring: TreffgjennomføringDTO,
  arbeidsgiverTreffIder: string[],
): ArbeidsgiverIntervjufordelingDTO[] => {
  const utgangspunkt = arbeidsgiverTreffIder.map((arbeidsgiverTreffId) => {
    const lagret = treffgjennomføring.intervjufordelinger.find(
      (fordeling) => fordeling.arbeidsgiverTreffId === arbeidsgiverTreffId,
    );
    const interesserte = treffgjennomføring.interesser
      .filter(
        (interesse) => interesse.arbeidsgiverTreffId === arbeidsgiverTreffId,
      )
      .map((interesse) => interesse.personTreffId);
    const ekskluderte = (lagret?.ekskludertePersonTreffIder ?? []).filter(
      (personTreffId) => interesserte.includes(personTreffId),
    );
    const inkluderte = (lagret?.inkludertePersonTreffIder ?? []).filter(
      (personTreffId) => interesserte.includes(personTreffId),
    );
    const uplasserte = interesserte.filter(
      (personTreffId) =>
        !inkluderte.includes(personTreffId) &&
        !ekskluderte.includes(personTreffId),
    );

    return {
      arbeidsgiverTreffId,
      inkludertePersonTreffIder: [...inkluderte, ...uplasserte],
      ekskludertePersonTreffIder: ekskluderte,
    };
  });

  const opptattePlasser = new Map<string, Set<number>>();
  const fordelt = new Map<string, ArbeidsgiverIntervjufordelingDTO>();

  [...utgangspunkt]
    .sort(
      (venstre, høyre) =>
        venstre.inkludertePersonTreffIder.length -
        høyre.inkludertePersonTreffIder.length,
    )
    .forEach((fordeling) => {
      const personer = fordeling.inkludertePersonTreffIder;
      const ledige = new Set(personer.map((_, plass) => plass));
      const nyRekkefølge: string[] = [];

      personer.forEach((personTreffId, dagensPlass) => {
        const opptatte =
          opptattePlasser.get(personTreffId) ?? new Set<number>();
        const nærmesteFørst = [...ledige].sort(
          (venstre, høyre) =>
            Math.abs(venstre - dagensPlass) - Math.abs(høyre - dagensPlass) ||
            venstre - høyre,
        );
        const plass =
          nærmesteFørst.find((kandidat) => !opptatte.has(kandidat)) ??
          nærmesteFørst[0];

        ledige.delete(plass);
        nyRekkefølge[plass] = personTreffId;
        opptatte.add(plass);
        opptattePlasser.set(personTreffId, opptatte);
      });

      fordelt.set(fordeling.arbeidsgiverTreffId, {
        ...fordeling,
        inkludertePersonTreffIder: nyRekkefølge,
      });
    });

  return utgangspunkt.map(
    (fordeling) => fordelt.get(fordeling.arbeidsgiverTreffId) ?? fordeling,
  );
};

export const lagArbeidsgiverRotasjon = (
  arbeidsgiverTreffIder: string[],
): ArbeidsgiverRotasjonDTO[] =>
  arbeidsgiverTreffIder.map((arbeidsgiverTreffId, indeks) => ({
    arbeidsgiverTreffId,
    førsteRomnummer: indeks + 1,
  }));

/**
 * På WorkOp-treff med minst én arbeidsgiver starter romfordelingen ved første
 * registrerte oppmøte, ikke når møteoppsettet lagres. Alle fremmøtte fordeles
 * jevnt, og arbeidsgiverne får hvert sitt startrom.
 */
export const startRomfordeling = (
  oppmøte: string[],
  antallRom: number,
  arbeidsgiverTreffIder: string[],
): Pick<TreffgjennomføringDTO, 'rom' | 'arbeidsgiverRekkefølge'> => ({
  rom: fordelJobbsøkerePåRom(oppmøte, antallRom),
  arbeidsgiverRekkefølge: lagArbeidsgiverRotasjon(arbeidsgiverTreffIder),
});

/**
 * Fjerner dem som ikke lenger er møtt, og legger nye fremmøtte i rommet med
 * færrest jobbsøkere. Ved likt antall velges laveste romnummer.
 */
export const oppdaterRomEtterOppmøte = (
  eksisterendeRom: RomDTO[],
  oppmøte: string[],
): RomDTO[] => {
  if (eksisterendeRom.length === 0) return [];

  const oppmøtteIder = new Set(oppmøte);
  const alleredeFordelt = new Set<string>();
  const oppdaterteRom = eksisterendeRom.map((rom) => ({
    ...rom,
    jobbsøkere: rom.jobbsøkere.filter((personTreffId) => {
      if (
        !oppmøtteIder.has(personTreffId) ||
        alleredeFordelt.has(personTreffId)
      ) {
        return false;
      }
      alleredeFordelt.add(personTreffId);
      return true;
    }),
  }));

  for (const personTreffId of oppmøte) {
    if (alleredeFordelt.has(personTreffId)) continue;

    const romMedFærrest = oppdaterteRom.reduce((minsteRom, rom) =>
      rom.jobbsøkere.length < minsteRom.jobbsøkere.length ||
      (rom.jobbsøkere.length === minsteRom.jobbsøkere.length &&
        rom.romnummer < minsteRom.romnummer)
        ? rom
        : minsteRom,
    );
    romMedFærrest.jobbsøkere.push(personTreffId);
    alleredeFordelt.add(personTreffId);
  }

  return oppdaterteRom;
};

/**
 * Sletting av en arbeidsgiver: startrommet fjernes, og romnumrene over blir
 * ett lavere. Navnene følger rommene sine. Før møteoppsettet er lagret kan rommet ha personer. De fordeles
 * da på rommet med færrest personer (laveste romnummer ved likt). Finnes
 * ingen andre rom, havner alle i rom 1. Etter lagring er rommet alltid tomt,
 * fordi slettingen ellers avvises.
 */
export const fjernRomVedSletting = (
  eksisterendeRom: RomDTO[],
  romnummer: number,
): RomDTO[] => {
  const fjernet = eksisterendeRom.find((rom) => rom.romnummer === romnummer);
  const gjenstående = eksisterendeRom
    .filter((rom) => rom.romnummer !== romnummer)
    .map((rom) => ({
      ...rom,
      romnummer: rom.romnummer > romnummer ? rom.romnummer - 1 : rom.romnummer,
      jobbsøkere: [...rom.jobbsøkere],
    }));
  const personer = fjernet?.jobbsøkere ?? [];
  if (gjenstående.length === 0)
    return [{ romnummer: 1, navn: null, jobbsøkere: personer }];

  for (const personTreffId of personer) {
    const romMedFærrest = gjenstående.reduce((minsteRom, rom) =>
      rom.jobbsøkere.length < minsteRom.jobbsøkere.length ||
      (rom.jobbsøkere.length === minsteRom.jobbsøkere.length &&
        rom.romnummer < minsteRom.romnummer)
        ? rom
        : minsteRom,
    );
    romMedFærrest.jobbsøkere.push(personTreffId);
  }
  return gjenstående;
};

export const toggleOppmøte = (
  oppmøte: string[],
  personTreffId: string,
): string[] =>
  oppmøte.includes(personTreffId)
    ? oppmøte.filter((id) => id !== personTreffId)
    : [...oppmøte, personTreffId];

/**
 * Gir jobbsøkeren det laveste ledige nummeret (≥ 1) i treffet, slik at numre
 * frigitt av fjernet oppmøte gjenbrukes. Har jobbsøkeren allerede et nummer,
 * beholdes det.
 */
export const tildelDeltakernummer = (
  deltakernummer: DeltakernummerDTO[],
  personTreffId: string,
): DeltakernummerDTO[] => {
  if (deltakernummer.some((rad) => rad.personTreffId === personTreffId)) {
    return deltakernummer;
  }

  const brukte = new Set(deltakernummer.map((rad) => rad.deltakernummer));
  let ledig = 1;
  while (brukte.has(ledig)) ledig++;

  return [...deltakernummer, { personTreffId, deltakernummer: ledig }];
};

/** Gjør nummeret ledig igjen når oppmøtet fjernes. Andre beholder sine numre. */
export const frigiDeltakernummer = (
  deltakernummer: DeltakernummerDTO[],
  personTreffId: string,
): DeltakernummerDTO[] =>
  deltakernummer.filter((rad) => rad.personTreffId !== personTreffId);

/**
 * Sorterer jobbsøkere etter deltakernummer, slik backend gjør ved lesing.
 * De uten nummer kommer sist i uendret rekkefølge (stabil sortering), så
 * rekkefølgen i treff uten numre ikke endres.
 */
export const sorterEtterDeltakernummer = (
  personTreffIder: string[],
  deltakernummer: DeltakernummerDTO[],
): string[] => {
  const oppslag = new Map(
    deltakernummer.map((rad) => [rad.personTreffId, rad.deltakernummer]),
  );
  return [...personTreffIder].sort((a, b) =>
    sammenlignDeltakernummer(oppslag.get(a), oppslag.get(b)),
  );
};
