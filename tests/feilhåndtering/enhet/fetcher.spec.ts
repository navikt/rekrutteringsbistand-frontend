import {
  getAPI,
  postApi,
  postApiUtenRetry,
  putApi,
  deleteApi,
} from '@/app/api/fetcher';
import { inviterJobbsøkere } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/inviterJobbsøkere';
import { lagreRomnavn } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/mutations';
import { opprettRekrutteringstreff } from '@/app/api/rekrutteringstreff/mutations';
import { opprettNyStilling } from '@/app/api/stilling/ny-stilling/opprettNyStilling';
import { oppdaterStilling } from '@/app/api/stilling/oppdater-stilling/oppdaterStilling';
import { mockBaseStilling } from '@/app/api/stilling/rekrutteringsbistandstilling/[slug]/mocks/stillingMock';
import { kopierStilling } from '@/app/api/stilling/rekrutteringsbistandstilling/kopier/[slug]/kopierStilling';
import { RekbisError } from '@/util/rekbisError';
import { expect, test } from '@playwright/test';
import { ZodError } from 'zod';

const opprinneligFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = opprinneligFetch;
});

test('bevarer tomme API-svar som tom streng', async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });

  for (const kall of [
    () => getAPI('http://localhost/api/test'),
    () => postApi('http://localhost/api/test', {}),
    () => postApiUtenRetry('http://localhost/api/test', {}),
    () => putApi('http://localhost/api/test', {}),
    () => deleteApi('http://localhost/api/test'),
  ]) {
    expect(await kall()).toBe('');
  }
});

test('batchinvitasjon forsøkes bare én gang ved transportfeil', async () => {
  let forsøk = 0;
  globalThis.fetch = async (url, options) => {
    forsøk++;
    expect(url).toBe('/api/rekrutteringstreff/test-treff/jobbsoker/inviter');
    expect(options?.method).toBe('POST');
    expect(options?.credentials).toBe('include');
    expect(JSON.parse(String(options?.body))).toEqual({
      personTreffIder: ['TEST-PERSON-1'],
    });
    throw new TypeError('Failed to fetch');
  };
  await expect(
    inviterJobbsøkere('test-treff', ['TEST-PERSON-1']),
  ).rejects.toBeInstanceOf(RekbisError);
  expect(forsøk).toBe(1);
});

test('romnavn lagres bare én gang ved transportfeil, så nyere navn ikke overskrives', async () => {
  let forsøk = 0;
  globalThis.fetch = async (_url, options) => {
    forsøk++;
    expect(options?.method).toBe('PUT');
    throw new TypeError('Failed to fetch');
  };
  await expect(
    lagreRomnavn('test-treff', {
      romnavn: [{ romnummer: 1, navn: 'Fjorden' }],
    }),
  ).rejects.toBeInstanceOf(RekbisError);
  expect(forsøk).toBe(1);
});

for (const [metode, kall] of [
  ['GET', () => getAPI('http://localhost/api/test')],
  ['POST', () => postApi('http://localhost/api/test', {})],
  ['PUT', () => putApi('http://localhost/api/test', {})],
  ['DELETE', () => deleteApi('http://localhost/api/test')],
] as const) {
  test(`${metode} beholder tre nettverksretry som standard`, async () => {
    let forsøk = 0;
    globalThis.fetch = async () => {
      forsøk++;
      throw new TypeError('Failed to fetch');
    };
    await expect(kall()).rejects.toBeInstanceOf(RekbisError);
    expect(forsøk).toBe(4);
  });
}

test('retryfri POST beholder HTTP-feil og sesjonsfeilmelding', async () => {
  globalThis.fetch = async () =>
    Response.json({ message: 'Testfeil' }, { status: 503 });
  await expect(
    postApiUtenRetry('http://localhost/api/test', {}),
  ).rejects.toMatchObject({ statuskode: 503, message: 'Serverfeil' });
  globalThis.fetch = async () => Response.json({}, { status: 401 });
  await expect(
    postApiUtenRetry('http://localhost/api/test', {}),
  ).rejects.toMatchObject({ statuskode: 401, message: 'Ikke autorisert' });
  globalThis.fetch = async () =>
    Response.json({ kode: 'SESJON_UTLØPT' }, { status: 401 });
  await expect(
    postApiUtenRetry('http://localhost/api/test', {}),
  ).rejects.toMatchObject({ statuskode: 401, message: 'Du er logget ut' });
});

test('returnerer JSON uendret fra den uvaliderte API-wrapperen', async () => {
  const svar = { data: { id: 'test-id' }, ekstra: ['a', null, 1] };
  globalThis.fetch = async () => Response.json(svar);

  expect(await getAPI('http://localhost/api/test')).toEqual(svar);
});

test('validerer opprettet stilling uten å endre forespørselen', async () => {
  const body = {
    kategori: 'STILLING',
    eierNavKontorEnhetId: '0000',
    rekrutteringstreffId: 'test-treff',
  };
  globalThis.fetch = async (_url, options) => {
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual(body);
    return Response.json(mockBaseStilling);
  };

  expect(await opprettNyStilling(body)).toEqual(mockBaseStilling);
});

test('avviser stillingssvar som mangler stillingen', async () => {
  globalThis.fetch = async () => Response.json({ status: 'ok' });

  await expect(opprettNyStilling({})).rejects.toBeInstanceOf(ZodError);
  await expect(oppdaterStilling(mockBaseStilling, {})).rejects.toBeInstanceOf(
    ZodError,
  );
});

test('bevarer vellykkede lagringer med kategori utenfor visningsskjemaet', async () => {
  const svar = {
    stilling: { uuid: 'test-stilling', versjon: 2, ekstra: 'behold' },
    stillingsinfo: { stillingskategori: 'ARBEIDSTRENING' },
  };
  globalThis.fetch = async () => Response.json(svar);

  expect(await opprettNyStilling({})).toEqual(svar);
  expect(await oppdaterStilling(mockBaseStilling, {})).toEqual(svar);
});

test('kopiering trenger ikke et stillingsobjekt i svaret', async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });

  expect(await kopierStilling('test-stilling')).toBe('');
});

test('krever treff-id og beholder øvrige felter ved opprettelse', async () => {
  const body = { tittel: 'Testtreff', opprettetAvNavkontorEnhetId: '0000' };
  const svar = { id: 'test-treff', tittel: body.tittel, status: 'UTKAST' };
  globalThis.fetch = async () => Response.json(svar);

  expect(await opprettRekrutteringstreff(body)).toEqual(svar);

  globalThis.fetch = async () => Response.json({ status: 'ok' });
  await expect(opprettRekrutteringstreff(body)).rejects.toBeInstanceOf(
    ZodError,
  );
});
