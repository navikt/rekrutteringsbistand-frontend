import { lagMøteoppsettbeskrivelse } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/romOgRotasjon/møteoppsettbeskrivelse';
import { expect, test } from '@playwright/test';

test('bruker entall om én jobbsøker og flertall om flere', () => {
  expect(
    lagMøteoppsettbeskrivelse({ antallMøtt: 1, antallRom: 3, harRom: true }),
  ).toBe(
    '1 jobbsøker har fått rom. Treffet har 3 rom, ett per arbeidsgiver. Når møteplanen er opprettet, kan du flytte jobbsøkeren til et annet rom.',
  );
  expect(
    lagMøteoppsettbeskrivelse({ antallMøtt: 4, antallRom: 3, harRom: true }),
  ).toBe(
    '4 jobbsøkere har fått rom. Treffet har 3 rom, ett per arbeidsgiver. Når møteplanen er opprettet, kan du flytte jobbsøkerne til andre rom.',
  );
});

test('lover ikke flytting når treffet bare har ett rom', () => {
  const tekst = lagMøteoppsettbeskrivelse({
    antallMøtt: 2,
    antallRom: 1,
    harRom: true,
  });
  expect(tekst).toBe('2 jobbsøkere har fått rom. Treffet har ett rom.');
  expect(tekst).not.toContain('flytte');
  expect(
    lagMøteoppsettbeskrivelse({ antallMøtt: 1, antallRom: 1, harRom: false }),
  ).toBe('Møteplanen setter opp ett rom til 1 jobbsøker som har møtt.');
});

test('beskriver fordelingen før rommene finnes, og når ingen har møtt', () => {
  expect(
    lagMøteoppsettbeskrivelse({ antallMøtt: 5, antallRom: 2, harRom: false }),
  ).toBe(
    'Møteplanen setter opp ett rom per arbeidsgiver, og fordeler 5 jobbsøkere som har møtt, på 2 rom.',
  );
  expect(
    lagMøteoppsettbeskrivelse({ antallMøtt: 0, antallRom: 2, harRom: false }),
  ).toBe(
    'Møteplanen setter opp ett rom per arbeidsgiver. Ingen jobbsøkere er registrert som møtt ennå.',
  );
});
