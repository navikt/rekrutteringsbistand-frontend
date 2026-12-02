import { gotoApp } from '@/tests/gotoApp';
import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

const AKTIV_ENHET_MANGLER_SVAR = {
  feil: 'Aktiv enhet mangler. Velg Nav-kontor og prøv igjen.',
  feilkode: 'AKTIV_ENHET_MANGLER',
  type: 'about:blank',
  title: 'Bad Request',
  status: 400,
};

/** Logghendelse slik pino-browser sender den til /api/logger. */
type Logghendelse = { level: { label: string }; tekst: string };

async function mockSøkMedAktivEnhetMangler(page: Page) {
  await page.route(/\/api\/rekrutteringstreff\/sok(\?|$)/, (route) =>
    route.fulfill({ status: 400, json: AKTIV_ENHET_MANGLER_SVAR }),
  );
}

function samleLogghendelser(page: Page): Logghendelse[] {
  const hendelser: Logghendelse[] = [];
  page.on('request', (request) => {
    if (!request.url().includes('/api/logger') || request.method() !== 'POST')
      return;
    const tekst = request.postData() ?? '';
    try {
      hendelser.push({ level: JSON.parse(tekst).level, tekst });
    } catch {
      hendelser.push({ level: { label: 'ukjent' }, tekst });
    }
  });
  return hendelser;
}

test.describe('Aktiv enhet mangler', () => {
  test('Viser feilmelding i treffsøket og logger bare på info', async ({
    page,
  }) => {
    await mockSøkMedAktivEnhetMangler(page);
    const hendelser = samleLogghendelser(page);

    await gotoApp(page, '/rekrutteringstreff?statuser=');

    await expect(page.getByText('Noe gikk galt!')).toBeVisible();
    await expect(page.getByText('Ugyldig forespørsel')).toBeVisible();

    const fraRekbisError = () =>
      hendelser.filter((h) => h.tekst.includes('AKTIV_ENHET_MANGLER'));
    const fraFeilmelding = () =>
      hendelser.filter((h) => h.tekst.includes('Error vist i UI'));

    await expect.poll(() => fraRekbisError().length).toBeGreaterThan(0);
    await expect.poll(() => fraFeilmelding().length).toBeGreaterThan(0);

    const relevante = [...fraRekbisError(), ...fraFeilmelding()];
    expect(relevante.map((h) => h.level.label)).toEqual(
      relevante.map(() => 'info'),
    );
    expect(
      hendelser.filter(
        (h) =>
          h.level.label === 'error' &&
          (h.tekst.includes('AKTIV_ENHET_MANGLER') ||
            h.tekst.includes('Ugyldig forespørsel')),
      ),
    ).toEqual([]);
  });
});
