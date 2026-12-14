import { endreArkivertStatus } from '@/app/api/kandidat/endreArkivertStatus';
import { logger } from '@navikt/next-logger';
import { expect, test } from '@playwright/test';
import { mock } from 'node:test';

const opprinneligFetch = globalThis.fetch;

function problemDetails(status: number, feil: string) {
  const statustekst = status === 400 ? 'Bad Request' : 'Internal Server Error';
  return {
    type: 'about:blank',
    title: statustekst,
    status,
    detail: statustekst,
    feil,
  };
}

const feillogger: unknown[][] = [];

test.beforeEach(() => {
  feillogger.length = 0;
  mock.method(logger, 'error', (...args: unknown[]) => {
    feillogger.push(args);
  });
});

test.afterEach(() => {
  globalThis.fetch = opprinneligFetch;
  mock.restoreAll();
});

for (const arkivert of [true, false]) {
  test(`sender arkivert=${arkivert} og Nav-kontor`, async () => {
    globalThis.fetch = async (url, options) => {
      expect(String(url)).toBe(
        '/api/kandidat/veileder/kandidatlister/TEST-LISTE/kandidater/TEST-KANDIDAT/arkivert',
      );
      expect(options?.method).toBe('PUT');
      expect(JSON.parse(String(options?.body))).toEqual({
        arkivert,
        navKontor: 'TEST-KONTOR',
      });
      return new Response(null, { status: 204 });
    };

    expect(
      await endreArkivertStatus(
        'TEST-LISTE',
        'TEST-KANDIDAT',
        arkivert,
        'TEST-KONTOR',
      ),
    ).toBe('oppdatert');
    expect(feillogger).toHaveLength(0);
  });
}

for (const format of ['tekst', 'problemdetails']) {
  test(`logger ikke forventet 400 med ${format}-svar`, async () => {
    const feil =
      'Kandidat TEST-KANDIDAT finnes ikke i arbeidsgivers kandidatliste';
    globalThis.fetch = async () =>
      format === 'tekst'
        ? new Response(feil, { status: 400 })
        : Response.json(problemDetails(400, feil), { status: 400 });

    expect(await endreArkivertStatus('TEST-LISTE', 'TEST-KANDIDAT', true)).toBe(
      'finnes-ikke',
    );
    expect(feillogger).toHaveLength(0);
  });
}

for (const { status, feil } of [
  { status: 400, feil: 'En annen ugyldig forespørsel' },
  { status: 500, feil: 'Serverfeil' },
  {
    status: 500,
    feil: 'Kandidat TEST-KANDIDAT finnes ikke i arbeidsgivers kandidatliste',
  },
]) {
  test(`logger og avviser ${status}: ${feil}`, async () => {
    const body = problemDetails(status, feil);
    globalThis.fetch = async () => Response.json(body, { status });

    await expect(
      endreArkivertStatus('TEST-LISTE', 'TEST-KANDIDAT', true),
    ).rejects.toMatchObject({
      statuskode: status,
      skjulLogger: false,
      details: JSON.stringify(body),
    });
    expect(feillogger).toHaveLength(1);
  });
}
