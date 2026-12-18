'use client';

import PraktiskeForhold from './Praktiskeforhold';
import ArbeidsgiverePanel from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/arbeidsgiver/ArbeidsgiverePanel';
import { useRekrutteringstreffData } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/useRekrutteringstreffData';
import InnleggForm from '@/app/rekrutteringstreff/[rekrutteringstreffId]/rediger/_ui/forms/InnleggForm';
import SynligISøkForm from '@/app/rekrutteringstreff/[rekrutteringstreffId]/rediger/_ui/forms/SynligISøkForm';
import TittelForm from '@/app/rekrutteringstreff/[rekrutteringstreffId]/rediger/_ui/forms/TittelForm';
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';
import { cn } from '@/lib/utils';
import { Box, Heading } from '@navikt/ds-react';
import { FC } from 'react';

interface RekrutteringstreffRedigeringProps {
  onUpdated?: () => void;
  onGåTilForhåndsvisning?: () => void;
}

const RekrutteringstreffRedigering: FC<RekrutteringstreffRedigeringProps> = ({
  onUpdated,
}) => {
  const {
    harPublisert,
    oppdaterData,
    treff: rekrutteringstreff,
  } = useRekrutteringstreffData();

  const håndterOppdatert = async () => {
    oppdaterData();
    onUpdated?.();
  };

  return (
    <div className='mx-auto max-w-5xl space-y-8'>
      <RekrutteringstreffRedigeringBox>
        <TittelForm onUpdated={håndterOppdatert} />
      </RekrutteringstreffRedigeringBox>
      <RekrutteringstreffRedigeringBox>
        <PraktiskeForhold />
      </RekrutteringstreffRedigeringBox>
      <RekrutteringstreffRedigeringBox>
        <InnleggForm onUpdated={håndterOppdatert} />
      </RekrutteringstreffRedigeringBox>
      {!harPublisert && (
        <>
          <RekrutteringstreffRedigeringBox>
            <Heading level='2' size='medium'>
              Arbeidsgivere
            </Heading>
            <ArbeidsgiverePanel />
          </RekrutteringstreffRedigeringBox>
          {rekrutteringstreff?.kategori ===
            RekrutteringstreffKategori.WORKOP && (
            <RekrutteringstreffRedigeringBox>
              <SynligISøkForm />
            </RekrutteringstreffRedigeringBox>
          )}
        </>
      )}

      <div aria-hidden className='h-80' />
    </div>
  );
};

interface RekrutteringstreffRedigeringBoxProps {
  children?: React.ReactNode;
  className?: string;
}

const RekrutteringstreffRedigeringBox: FC<
  RekrutteringstreffRedigeringBoxProps
> = ({ children, className }) => {
  return (
    <Box
      background='neutral-soft'
      borderColor='neutral-subtle'
      borderRadius='12'
      borderWidth='1'
      padding='space-24'
      className={cn('space-y-4', className)}
    >
      {children}
    </Box>
  );
};

export default RekrutteringstreffRedigering;
