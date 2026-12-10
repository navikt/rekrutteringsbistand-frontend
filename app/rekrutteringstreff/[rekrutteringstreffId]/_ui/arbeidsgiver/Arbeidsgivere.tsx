'use client';

import { useErTreffEier } from '../useErTreffEier';
import ArbeidsgiverListeItem from './ArbeidsgiverListeItem';
import LeggTilArbeidsgiverKnapp from './LeggTilArbeidsgiverKnapp';
import SlettArbeidsgiverModal from './SlettArbeidsgiverModal';
import { useRedigerBehov } from './useRedigerBehov';
import { useRomendringVedSletting } from './useRomendringVedSletting';
import { slettArbeidsgiver } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/mutations';
import {
  ArbeidsgiverDTO,
  useRekrutteringstreffArbeidsgivere,
} from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivere';
import { useOppdaterArbeidsgivere } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useOppdaterArbeidsgivere';
import { useRekrutteringstreffData } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/useRekrutteringstreffData';
import { useRekrutteringstreffContext } from '@/app/rekrutteringstreff/_providers/RekrutteringstreffContext';
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';
import SWRLaster from '@/components/SWRLaster';
import { PencilIcon } from '@navikt/aksel-icons';
import { Alert, BodyShort, Button, HStack, Tooltip } from '@navikt/ds-react';
import { useState } from 'react';

const Arbeidsgivere = () => {
  const { rekrutteringstreffId } = useRekrutteringstreffContext();
  const { treff } = useRekrutteringstreffData();
  const erWorkOp = treff?.kategori === RekrutteringstreffKategori.WORKOP;

  const arbeidsgivereHook =
    useRekrutteringstreffArbeidsgivere(rekrutteringstreffId);
  const oppdaterArbeidsgivere = useOppdaterArbeidsgivere(rekrutteringstreffId);
  const erEier = useErTreffEier();
  const { advarselVedSletting, startromnummer, henterRom, hentRomPåNytt } =
    useRomendringVedSletting({
      rekrutteringstreffId,
      erWorkOp,
      erEier,
    });

  const {
    åpneRediger,
    behovPerArbeidsgiver,
    aktivRedigeringArbeidsgiverTreffId,
    redigerBehovDialogId,
    dialog,
  } = useRedigerBehov();

  const [sletterArbeidsgiver, setSletterArbeidsgiver] = useState(false);

  const bekreftSlett = async (arbeidsgiver: ArbeidsgiverDTO) => {
    if (!arbeidsgiver) return;
    try {
      setSletterArbeidsgiver(true);
      await slettArbeidsgiver(
        rekrutteringstreffId,
        arbeidsgiver.arbeidsgiverTreffId ?? arbeidsgiver.organisasjonsnummer,
      );
      await oppdaterArbeidsgivere();
    } finally {
      setSletterArbeidsgiver(false);
    }
  };

  return (
    <SWRLaster hooks={[arbeidsgivereHook]}>
      {(arbeidsgivere) => (
        <div className='flex flex-col gap-4 p-4'>
          <div className='text-right'>
            <LeggTilArbeidsgiverKnapp størrelse={'small'} />
          </div>
          {erWorkOp && arbeidsgivere.length < 5 && (
            <Alert variant='info' size='small'>
              Det skal planlegges for 5 arbeidsgivere i et WorkOp-møte.
            </Alert>
          )}
          {arbeidsgivere.length === 0 ? (
            <BodyShort>Ingen arbeidsgivere lagt til</BodyShort>
          ) : (
            <div className='space-y-2'>
              {arbeidsgivere.map((arbeidsgiver, index) => {
                const kunEnArbeidsgiver = arbeidsgivere.length === 1;
                const id = arbeidsgiver.arbeidsgiverTreffId;
                const behov = id ? behovPerArbeidsgiver.get(id) : null;
                const action = (
                  <HStack gap='space-4' align='center'>
                    {erEier && id && (
                      <Button
                        type='button'
                        size='small'
                        variant='tertiary'
                        icon={<PencilIcon aria-hidden />}
                        onClick={() => åpneRediger(arbeidsgiver)}
                        aria-haspopup='dialog'
                        aria-controls={
                          aktivRedigeringArbeidsgiverTreffId === id
                            ? redigerBehovDialogId
                            : undefined
                        }
                        aria-label={`${behov ? 'Rediger behov' : 'Legg til behov'} for ${arbeidsgiver.navn}`}
                      >
                        {behov ? 'Rediger behov' : 'Legg til behov'}
                      </Button>
                    )}
                    <SlettArbeidsgiverModal
                      navn={arbeidsgiver.navn}
                      advarsel={advarselVedSletting(
                        arbeidsgiver.arbeidsgiverTreffId,
                      )}
                      startromnummer={startromnummer(
                        arbeidsgiver.arbeidsgiverTreffId,
                      )}
                      henterRom={henterRom}
                      onOpen={hentRomPåNytt}
                      loading={sletterArbeidsgiver}
                      disabled={kunEnArbeidsgiver || sletterArbeidsgiver}
                      onConfirm={() => bekreftSlett(arbeidsgiver)}
                      variant='trash'
                      renderTrigger={({ button }) =>
                        kunEnArbeidsgiver ? (
                          <Tooltip
                            content='Treffet må alltid ha en arbeidsgiver som deltar. Legg til en ny arbeidsgiver først.'
                            className='max-w-[200px] text-left'
                            describesChild
                          >
                            {button}
                          </Tooltip>
                        ) : (
                          button
                        )
                      }
                    />
                  </HStack>
                );
                return (
                  <div key={index}>
                    <ArbeidsgiverListeItem
                      arbeidsgiver={arbeidsgiver}
                      actionSlot={action}
                    />
                  </div>
                );
              })}
            </div>
          )}
          {dialog}
        </div>
      )}
    </SWRLaster>
  );
};

export default Arbeidsgivere;
