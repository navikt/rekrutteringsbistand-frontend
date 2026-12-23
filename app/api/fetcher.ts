import { RekbisError } from '@/util/rekbisError';
import { erSesjonUtløptSvar, markerSesjonUtløpt } from '@/util/sesjonUtløpt';
import { lagValideringsfeilmelding } from '@/util/valideringsfeil';
import { logger } from '@navikt/next-logger';
import {
  createFetcher,
  hentEsFørsteKilde,
  hentEsKilder,
  type ApiFeilinfo,
  type FetcherKonfigurasjon,
  type Nettverksfeilinfo,
  type ValideringsfeilInfo,
} from '@navikt/toi-next-frontend/api';
import { type z } from 'zod';

export interface fetchOptions {
  skjulFeilmelding?: boolean | number | number[]; // bool eller http kode(r)
  queryParams?: URLSearchParams;
}

export const SESJON_UTLØPT_MELDING = 'Du er logget ut';

export const erSesjonUtløptFeil = (error: unknown) =>
  error instanceof RekbisError &&
  error.statuskode === 401 &&
  error.message === SESJON_UTLØPT_MELDING;

const getErrorTitle = (statusCode: number, detaljer?: unknown): string => {
  switch (true) {
    case statusCode === 400:
      return 'Ugyldig forespørsel';
    case statusCode === 401:
      return 'Ikke autorisert';
    case statusCode === 403:
      return 'Ingen tilgang';
    case statusCode === 404:
      return 'Ressurs ikke funnet';
    case statusCode === 409:
      return 'Konflikt i dataene';
    case statusCode === 410:
      return 'Ressurs ikke lenger tilgjengelig';
    case statusCode === 422:
      return lagValideringsfeilmelding(detaljer);
    case statusCode >= 500:
      return 'Serverfeil';
    default:
      return 'Ukjent feil';
  }
};

const fetcherKonfigurasjon: FetcherKonfigurasjon = {
  standardvalg: { credentials: 'include' },
  timeoutMs: 30000,
  maxForsøk: 3,
  lagFeil: (info: ApiFeilinfo) => {
    const sesjonUtløpt =
      info.status === 401 && erSesjonUtløptSvar(info.detaljer);
    if (sesjonUtløpt) {
      markerSesjonUtløpt();
    }
    return new RekbisError({
      message: sesjonUtløpt
        ? SESJON_UTLØPT_MELDING
        : getErrorTitle(info.status, info.detaljer),
      url: info.url,
      statuskode: info.status,
      details:
        typeof info.detaljer === 'string'
          ? info.detaljer
          : JSON.stringify(info.detaljer),
      skjulLogger: info.skjulFeilmelding,
    });
  },
  lagNettverksfeil: (info: Nettverksfeilinfo) =>
    new RekbisError({
      message: 'Nettverksfeil: Kunne ikke koble til serveren',
      url: info.url,
      error: info.feil,
      details: `Error type: ${
        info.feil instanceof Error
          ? info.feil.constructor.name
          : typeof info.feil
      }, Message: ${
        info.feil instanceof Error ? info.feil.message : String(info.feil)
      }`,
    }),
  loggValidering: (info: ValideringsfeilInfo) =>
    logger.warn(
      {
        antallFeil: info.antallFeil,
        schema: info.schema,
        zodFeil: info.feil,
        zodFeilTekst: info.feil.map(
          (f) => `${f.sti} → ${f.melding} (kode=${f.kode}, verdi=${f.verdi})`,
        ),
      },
      'Zod-validering feilet',
    ),
};

const fetcher = createFetcher(fetcherKonfigurasjon);
const fetcherUtenRetry = createFetcher({
  ...fetcherKonfigurasjon,
  maxForsøk: 0,
});

const tilValg = (options?: fetchOptions) => ({
  queryParams: options?.queryParams,
  skjulFeilmelding: options?.skjulFeilmelding,
});

// Behold appens kontrakt: tomt svar (204/tom body) gir '', ikke undefined
const medTomStreng = (data: unknown): unknown =>
  data === undefined ? '' : data;

export const getAPI = async (
  url: string,
  options?: fetchOptions,
): Promise<unknown> => medTomStreng(await fetcher.get(url, tilValg(options)));

export const postApi = async (
  url: string,
  body: object,
  options?: fetchOptions,
): Promise<unknown> =>
  medTomStreng(await fetcher.post(url, body, tilValg(options)));

export const postApiUtenRetry = async (
  url: string,
  body: object,
  options?: fetchOptions,
): Promise<unknown> =>
  medTomStreng(await fetcherUtenRetry.post(url, body, tilValg(options)));

export const putApi = async (
  url: string,
  body: object,
  options?: fetchOptions,
): Promise<unknown> =>
  medTomStreng(await fetcher.put(url, body, tilValg(options)));

export const putApiUtenRetry = async (
  url: string,
  body: object,
  options?: fetchOptions,
): Promise<unknown> =>
  medTomStreng(await fetcherUtenRetry.put(url, body, tilValg(options)));

export const deleteApi = async (
  url: string,
  body?: object,
  options?: fetchOptions,
): Promise<unknown> =>
  medTomStreng(await fetcher.delete(url, body, tilValg(options)));

export const getAPIwithSchema =
  <T>(schema: z.ZodType<T>, options?: fetchOptions) =>
  async (url: string): Promise<T> => {
    const data = await getAPI(url, options);
    return fetcher.validerSchema(schema, data);
  };

type postApiProps = {
  url: string;
  body?: object;
  options?: fetchOptions;
};

export const postApiWithSchema =
  <T>(schema: z.ZodType<T>) =>
  async (props: postApiProps): Promise<T> => {
    const data = await postApi(props.url, props.body ?? {}, props.options);
    return fetcher.validerSchema(schema, data);
  };

export const postApiWithSchemaEs =
  <T>(schema: z.ZodType<T>) =>
  async (props: postApiProps): Promise<T> => {
    const data = await postApi(props.url, props.body ?? {}, props.options);
    return fetcher.validerSchema(schema, hentEsFørsteKilde(data));
  };

export const getApiWithSchemaEs =
  <T>(schema: z.ZodType<T>) =>
  async (props: postApiProps): Promise<T> => {
    const data = await getAPI(props.url);
    return fetcher.validerSchema(schema, hentEsKilder(data));
  };
