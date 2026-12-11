'use client';

import { useErTreffEier } from '../useErTreffEier';
import ArbeidsgiverKort from './ArbeidsgiverKort';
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
import { FC, useState } from 'react';

const ArbeidsgiverePanel: FC = () => {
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
  const { åpneRediger, behovPerArbeidsgiver, dialog } = useRedigerBehov();
  const [sletter, setSletter] = useState(false);
  const slettSisteArbeidsgiverTooltip =
    'Treffet må alltid ha en arbeidsgiver som deltar. Legg til en ny arbeidsgiver først.';

  const bekreftSlett = async (a: ArbeidsgiverDTO) => {
    try {
      setSletter(true);
      await slettArbeidsgiver(
        rekrutteringstreffId,
        a.arbeidsgiverTreffId ?? a.organisasjonsnummer,
      );
      await oppdaterArbeidsgivere();
    } finally {
      setSletter(false);
    }
  };

  const lagAction = (a: ArbeidsgiverDTO, kunEnArbeidsgiver: boolean) => {
    const id = a.arbeidsgiverTreffId;
    const harBehov = id ? Boolean(behovPerArbeidsgiver.get(id)) : false;
    const slettKnapp = (
      <SlettArbeidsgiverModal
        navn={a.navn}
        advarsel={advarselVedSletting(a.arbeidsgiverTreffId)}
        startromnummer={startromnummer(a.arbeidsgiverTreffId)}
        henterRom={henterRom}
        onOpen={hentRomPåNytt}
        loading={sletter}
        disabled={kunEnArbeidsgiver || sletter}
        onConfirm={() => bekreftSlett(a)}
        variant='cross'
        triggerAriaLabel={`Fjern ${a.navn}`}
        renderTrigger={
          kunEnArbeidsgiver
            ? ({ button }) => (
                <Tooltip content={slettSisteArbeidsgiverTooltip} describesChild>
                  {button}
                </Tooltip>
              )
            : undefined
        }
      />
    );

    return (
      <HStack gap='space-4' align='center'>
        {erEier && id && (
          <Button
            type='button'
            size='small'
            variant='tertiary'
            icon={<PencilIcon aria-hidden />}
            onClick={() => åpneRediger(a)}
            aria-label={`${harBehov ? 'Rediger behov' : 'Legg til behov'} for ${a.navn}`}
          >
            {harBehov ? 'Rediger behov' : 'Legg til behov'}
          </Button>
        )}
        {slettKnapp}
      </HStack>
    );
  };

  return (
    <SWRLaster hooks={[arbeidsgivereHook]}>
      {(arbeidsgivere) => (
        <div className='space-y-4'>
          {erWorkOp && arbeidsgivere.length < 5 && (
            <Alert variant='info' size='small'>
              Det skal planlegges for 5 arbeidsgivere i et WorkOp møte.
            </Alert>
          )}
          {Array.isArray(arbeidsgivere) && arbeidsgivere.length > 0 ? (
            <ul>
              {arbeidsgivere.map((a, index) => (
                <li key={index}>
                  <ArbeidsgiverKort
                    navn={a.navn}
                    organisasjonsnummer={a.organisasjonsnummer}
                    gateadresse={a.gateadresse}
                    postnummer={a.postnummer}
                    poststed={a.poststed}
                    actionSlot={lagAction(a, arbeidsgivere.length === 1)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <BodyShort>Ingen arbeidsgivere lagt til</BodyShort>
          )}

          <LeggTilArbeidsgiverKnapp />
          {dialog}
        </div>
      )}
    </SWRLaster>
  );
};

export default ArbeidsgiverePanel;
