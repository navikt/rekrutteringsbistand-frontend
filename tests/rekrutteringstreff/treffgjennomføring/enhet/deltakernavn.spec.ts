import {
  formaterDeltakernavn,
  lagJobbsøkeroppslag,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';
import { expect, test } from '@playwright/test';

test('viser de navnedelene som finnes, eller en reserveverdi', () => {
  expect(formaterDeltakernavn('Testfornavn', 'Testetternavn')).toBe(
    'Testfornavn Testetternavn',
  );
  expect(formaterDeltakernavn('Testfornavn', null)).toBe('Testfornavn');
  expect(formaterDeltakernavn(null, 'Testetternavn')).toBe('Testetternavn');
  expect(formaterDeltakernavn(null, null, 'Ukjent')).toBe('Ukjent');
});

test('viser deltakernummer foran fullt navn når nummeret finnes', () => {
  const oppslag = lagJobbsøkeroppslag(
    [
      {
        personTreffId: 'test-med-nummer',
        fornavn: 'Testfornavn',
        etternavn: 'Prøveetternavn',
      },
      {
        personTreffId: 'test-uten-nummer',
        fornavn: 'Eksempelfornavn',
        etternavn: 'Testetternavn',
      },
    ],
    {
      deltakernummer: [{ personTreffId: 'test-med-nummer', deltakernummer: 7 }],
    },
  );
  expect(oppslag.navnPåJobbsøker('test-med-nummer')).toBe(
    '7. Testfornavn Prøveetternavn',
  );
  expect(oppslag.navnPåJobbsøker('test-uten-nummer')).toBe(
    'Eksempelfornavn Testetternavn',
  );
});

test('håndterer både manglende navn og en ukjent deltaker', () => {
  const oppslag = lagJobbsøkeroppslag(
    [{ personTreffId: 'test-uten-navn', fornavn: null, etternavn: null }],
    { deltakernummer: [] },
  );
  expect(oppslag.navnPåJobbsøker('test-uten-navn')).toBe('test-uten-navn');
  expect(oppslag.navnPåJobbsøker('test-ukjent')).toBe('Ukjent jobbsøker');
});
