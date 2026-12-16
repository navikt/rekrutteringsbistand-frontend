const jobbsøkere = (antall: number) =>
  antall === 1 ? '1 jobbsøker' : `${antall} jobbsøkere`;

/**
 * Teksten over skjemaet for møteoppsettet. Bruker entall og flertall riktig,
 * og nevner flytting bare når treffet har mer enn ett rom.
 */
export const lagMøteoppsettbeskrivelse = ({
  antallMøtt,
  antallRom,
  harRom,
}: {
  antallMøtt: number;
  antallRom: number;
  /** Sant når de fremmøtte allerede er fordelt på rom. */
  harRom: boolean;
}): string => {
  if (antallMøtt === 0)
    return 'Møteplanen setter opp ett rom per arbeidsgiver. Ingen jobbsøkere er registrert som møtt ennå.';
  if (!harRom) {
    if (antallRom === 1)
      return `Møteplanen setter opp ett rom til ${jobbsøkere(antallMøtt)} som har møtt.`;
    return `Møteplanen setter opp ett rom per arbeidsgiver, og fordeler ${jobbsøkere(antallMøtt)} som har møtt, på ${antallRom} rom.`;
  }
  if (antallRom === 1)
    return `${jobbsøkere(antallMøtt)} har fått rom. Treffet har ett rom.`;
  const flytting =
    antallMøtt === 1
      ? 'Når møteplanen er opprettet, kan du flytte jobbsøkeren til et annet rom.'
      : 'Når møteplanen er opprettet, kan du flytte jobbsøkerne til andre rom.';
  return `${jobbsøkere(antallMøtt)} har fått rom. Treffet har ${antallRom} rom, ett per arbeidsgiver. ${flytting}`;
};
