import { XMarkIcon } from '@navikt/aksel-icons';
import { Button, ReadMore } from '@navikt/ds-react';
import type { ReactNode } from 'react';

interface Jobbsøker {
  personTreffId: string;
  fornavn: string;
  etternavn: string;
  fødselsnummer: string;
}

interface Props<T extends Jobbsøker> {
  tittel: string;
  jobbsøkere: T[];
  onFjern: (id: string) => void;
  disabled: boolean;
  beskrivelse?: (jobbsøker: T) => ReactNode;
  erFullført?: (jobbsøker: T) => boolean;
}

export default function JobbsøkerModalUtvalg<T extends Jobbsøker>({
  tittel,
  jobbsøkere,
  onFjern,
  disabled,
  beskrivelse,
  erFullført,
}: Props<T>) {
  if (jobbsøkere.length === 0) return null;
  return (
    <ReadMore header={tittel} defaultOpen={jobbsøkere.length <= 5}>
      <ul className='divide-y'>
        {jobbsøkere.map((j) => {
          const navn =
            `${j.fornavn} ${j.etternavn}`.trim() || 'Jobbsøker uten navn';
          return (
            <li key={j.personTreffId} className='flex items-center gap-4 py-2'>
              <div className='min-w-0 flex-1 break-words'>
                <p>{navn}</p>
                <p className='text-text-subtle'>{j.fødselsnummer}</p>
                {beskrivelse && <p>{beskrivelse(j)}</p>}
              </div>
              {!erFullført?.(j) && (
                <Button
                  variant='tertiary'
                  size='small'
                  icon={<XMarkIcon aria-hidden />}
                  aria-label={`Fjern ${navn}`}
                  disabled={disabled}
                  onClick={() => onFjern(j.personTreffId)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </ReadMore>
  );
}
