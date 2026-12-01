import { erSesjonUtløptFeil } from '@/app/api/fetcher';
import { rapporterFeil } from '@/util/apm';
import {
  erChunkfeil,
  lastPåNyttVedChunkfeil,
} from '@/util/lastPåNyttVedChunkfeil';
import { erAktivEnhetMangler, RekbisError } from '@/util/rekbisError';
import { markerSesjonUtløpt } from '@/util/sesjonUtløpt';
import { Alert, BodyShort, Button, CopyButton } from '@navikt/ds-react';
import { logger } from '@navikt/next-logger';
import { useEffect, useState } from 'react';
import { ZodError } from 'zod';

export interface IFeilmelding {
  error?: RekbisError | unknown;
  zodError?: ZodError;
  message?: string;
}

const Feilmelding: React.FC<IFeilmelding> = ({ zodError, error, message }) => {
  const [showError, setShowError] = useState(false);

  // Log error hvis ikke rekbisError
  useEffect(() => {
    if (error) {
      if (erChunkfeil(error)) {
        lastPåNyttVedChunkfeil(error);
        return;
      }
      if (erSesjonUtløptFeil(error)) {
        markerSesjonUtløpt();
      } else if (error instanceof RekbisError) {
        const erInfo =
          error.message.startsWith('Nettverksfeil') ||
          error.statuskode === 403 ||
          erAktivEnhetMangler(error);
        const loggData = {
          operationId: error.feilkode,
          errorType: 'RekbisError',
        };
        const loggMelding = 'Error vist i UI: ' + (error.message || message);
        // Kall metodene direkte på logger: pino krever riktig `this`
        if (erInfo) {
          logger.info(loggData, loggMelding);
        } else {
          logger.warn(loggData, loggMelding);
        }
      } else {
        rapporterFeil(error);
        logger.error(
          {
            url: window.location.pathname,
            komponent: 'Feilmelding',
            err: error instanceof Error ? error : null,
            errorType: error?.constructor?.name || typeof error,
            stack: error instanceof Error ? error.stack : undefined,
            message: error instanceof Error ? error.message : undefined,
            name: error instanceof Error ? error.name : undefined,
          },
          `Feil vist hos bruker (${message})`,
        );
      }
    }
  }, [error, message]);

  if (zodError) {
    logger.info({ zodError: zodError }, 'ZodError');
    return (
      <Alert className='w-full' style={{ margin: '1rem' }} variant='error'>
        <strong>Feil ved validering av data (ZodError)</strong>
        <BodyShort>Antall feil {zodError?.issues.length ?? 'N/A'}</BodyShort>
        <Button
          className='mt-4 mb-4'
          size='small'
          variant={showError ? 'secondary-neutral' : 'secondary'}
          onClick={() => setShowError(!showError)}
        >
          {showError ? 'Skjul' : 'Vis'} detaljert feilmelding
        </Button>
        {showError && (
          <div>
            {zodError?.issues?.map((e, i) => (
              <div key={i} className='mb-2'>
                <dd>
                  <strong>{e.code}:</strong> {e.message}
                </dd>
                <dt>
                  <strong>Path:</strong>{' '}
                  {e.path && <span> {e.path.join('.')}</span>}
                </dt>
              </div>
            ))}
          </div>
        )}
      </Alert>
    );
  }

  // Vises som felles varsel øverst på siden (SesjonUtløptVarsel)
  if (erSesjonUtløptFeil(error)) {
    return null;
  }

  if (error instanceof RekbisError && error.statuskode === 403) {
    return (
      <div style={{ width: '100%' }}>
        <Alert style={{ margin: '1rem' }} variant='warning'>
          <BodyShort className='font-bold'>Du har ikke tilgang</BodyShort>
          <BodyShort>
            Du mangler tilgang til å se denne informasjonen. Kontakt din leder
            eller identansvarlig hvis du mener du skal ha tilgang.
          </BodyShort>
        </Alert>
      </div>
    );
  }

  if (error instanceof RekbisError) {
    return (
      <div style={{ width: '100%' }}>
        <Alert style={{ margin: '1rem' }} variant='error'>
          <BodyShort className='font-bold'>Noe gikk galt!</BodyShort>

          {error.feilkode && (
            <dl className='my-4'>
              <dt className='font-bold italic'>
                Feilkode for rapportering av feil:
              </dt>
              <dd className='ml-4 flex items-center'>
                {error.feilkode}{' '}
                <CopyButton className='ml-2' copyText={error.feilkode} />
              </dd>
            </dl>
          )}
          <BodyShort className='font-bold'>
            {error.message || 'Ukjent feil'}
          </BodyShort>
          <Button
            className='mt-4 mb-4'
            size='small'
            variant={showError ? 'secondary-neutral' : 'secondary'}
            onClick={() => setShowError(!showError)}
          >
            {showError ? 'Skjul' : 'Vis'} detaljert feilmelding
          </Button>
          {showError && (
            <dl>
              <dt className='font-bold italic'>Teknisk feilmelding</dt>
              <dd className='mb-4 ml-4'>{error.details ?? error.stack}</dd>
            </dl>
          )}
        </Alert>
      </div>
    );
  }

  return (
    <Alert style={{ margin: '1rem' }} variant='error'>
      <BodyShort className='font-bold'>Noe gikk galt!</BodyShort>
      <BodyShort>
        {message ??
          'Ukjent feil ikke håndtert. Rapporter inn via fagsystemsak.'}
      </BodyShort>
    </Alert>
  );
};

export default Feilmelding;
