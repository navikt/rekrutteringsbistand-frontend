'use client';

import { publiserRekrutteringstreff } from '@/app/api/rekrutteringstreff/[...slug]/statushendelser/mutations';
import { useRekrutteringstreffAutoLagre } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/rediger/_ui/autolagring/RekrutteringstreffAutoLagringProvider';
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';
import { RekbisError } from '@/util/rekbisError';
import { EyeIcon } from '@navikt/aksel-icons';
import { BodyShort, Box, Button, Modal } from '@navikt/ds-react';
import { FC, useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';

type Props = {
  erPubliseringklar: boolean;
  rekrutteringstreffId: string;
  oppdaterData: () => void;
  onPublisert?: () => void;
  kategori: string;
};

const PubliserRekrutteringstreffButton: FC<Props> = ({
  erPubliseringklar,
  rekrutteringstreffId,
  oppdaterData,
  onPublisert,
  kategori,
}) => {
  const { watch } = useFormContext();
  const [laster, setLaster] = useState(false);
  const modalRef = useRef<HTMLDialogElement>(null);
  const closingRef = useRef(false);
  const { lagreNaa } = useRekrutteringstreffAutoLagre();

  const tittelKiSjekket = watch('tittelKiSjekket') ?? false;
  const innleggKiSjekket = watch('htmlContentKiSjekket') ?? false;
  const tittelKiFeil = watch('tittelKiFeil') ?? false;
  const innleggKiFeil = watch('htmlContentKiFeil') ?? false;

  const kiOk =
    tittelKiSjekket && innleggKiSjekket && !tittelKiFeil && !innleggKiFeil;

  const erDisabled = !erPubliseringklar || !kiOk || laster;

  const åpneModal = () => modalRef.current?.showModal();
  const lukkModal = () => {
    if (!laster) {
      modalRef.current?.close();
    }
  };

  const handleBekreftPublisering = async () => {
    if (laster) return;
    setLaster(true);
    let skalLukke = false;
    try {
      await lagreNaa();
      await publiserRekrutteringstreff(rekrutteringstreffId);
      oppdaterData();
      onPublisert?.();
      skalLukke = true;
    } catch (error) {
      new RekbisError({
        message: 'Publisering av rekrutteringstreff feilet',
        error,
      });
    } finally {
      if (skalLukke) {
        closingRef.current = true;
        modalRef.current?.close();
        // Tilbakestill flagg etter en microtask slik at onClose har prosessert
        setTimeout(() => {
          closingRef.current = false;
        }, 0);
      }
      setLaster(false);
    }
  };

  const rekrutteringstreffTekst = (
    <>
      <li>Nav-ansatte i rekrutteringsbistand</li>
      <li>Nav-brukere som blir invitert via aktivitetsplanen</li>
    </>
  );

  const workOpTekst = (
    <>
      <li>Eier(e) av denne WorkOp-en</li>
      <li>
        Nav-ansatte i rekrutteringsbistand, dersom {'"Vis i søk"'} er valgt
      </li>
      <li>Nav-ansatte eier(e) sender intern delingslenke til</li>
      <li>Nav-brukere som blir invitert via aktivitetsplanen</li>
    </>
  );

  const erWorkOp = kategori === RekrutteringstreffKategori.WORKOP;

  return (
    <>
      <Button
        type='button'
        size='small'
        disabled={erDisabled}
        loading={laster}
        onClick={åpneModal}
      >
        Publiser {erWorkOp ? 'WorkOp' : 'treffet'}
      </Button>
      <Modal
        ref={modalRef}
        onClose={() => {
          if (closingRef.current) {
            return;
          }
          if (laster) {
            modalRef.current?.showModal();
          }
        }}
        header={{ heading: `Publiser ${erWorkOp ? 'WorkOp' : 'treffet'}` }}
      >
        <Modal.Body>
          <div className='bg-bg-subtle rounded-md p-4'>
            <Box>
              <BodyShort className='font-bold'>
                Dette skjer når du publiserer {erWorkOp ? 'WorkOp' : 'treffet'}
              </BodyShort>
              <div className='mt-4 flex items-center gap-2'>
                <EyeIcon fontSize='1.5rem' aria-hidden />
                <BodyShort className='flex-1'>
                  {erWorkOp ? 'WorkOp-en' : 'Treffet'} blir synlig for:
                </BodyShort>
              </div>
              <ul className='mt-1 list-disc pl-16'>
                {erWorkOp ? workOpTekst : rekrutteringstreffTekst}
              </ul>
            </Box>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type='button'
            variant='primary'
            size='small'
            loading={laster}
            onClick={() => void handleBekreftPublisering()}
          >
            Publiser
          </Button>
          <Button
            type='button'
            variant='secondary'
            size='small'
            disabled={laster}
            onClick={lukkModal}
          >
            Avbryt
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default PubliserRekrutteringstreffButton;
