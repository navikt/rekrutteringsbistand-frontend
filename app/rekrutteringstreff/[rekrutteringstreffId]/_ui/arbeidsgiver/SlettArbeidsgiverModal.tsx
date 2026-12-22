'use client';

import { lagSlettArbeidsgiverFeilmelding } from './slettArbeidsgiverFeilmelding';
import { ariaDeaktivertKnappKlasse } from '@/components/ui/ariaDeaktivertKnapp';
import { TrashIcon, XMarkIcon } from '@navikt/aksel-icons';
import {
  Alert,
  BodyShort,
  Button,
  InlineMessage,
  Modal,
} from '@navikt/ds-react';
import type { ReactElement, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface SlettArbeidsgiverModalProps {
  navn?: string;
  /** Vises som advarsel i bekreftelsen, for eksempel når jobbsøkere får nytt rom. */
  advarsel?: string;
  /** Rommet arbeidsgiveren starter i, slik det vises. Brukes i feilteksten når jobbsøkere sitter der. */
  startrom?: string;
  /** Rommene hentes ennå. Slettingen venter til vi vet om noen får nytt romnummer eller romnavn. */
  henterRom?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
  onAfterClose?: () => void;
  onOpen?: () => void;
  variant?: 'trash' | 'cross';
  triggerLabel?: string;
  triggerAriaLabel?: string;
  renderTrigger?: (args: {
    button: ReactElement;
    open: () => void;
    disabled: boolean;
  }) => ReactNode;
}

const SlettArbeidsgiverModal = ({
  navn,
  advarsel,
  startrom,
  henterRom,
  loading,
  disabled,
  onConfirm,
  onCancel,
  onAfterClose,
  onOpen,
  variant = 'trash',
  triggerLabel,
  triggerAriaLabel,
  renderTrigger,
}: SlettArbeidsgiverModalProps) => {
  const modalRef = useRef<HTMLDialogElement>(null);
  const [modalAction, setModalAction] = useState<'open' | 'close' | null>(null);
  const [feil, setFeil] = useState<string | null>(null);

  const closeModal = useCallback(() => {
    setFeil(null);
    setModalAction('close');
  }, []);

  const handleOpen = useCallback(() => {
    if (disabled || loading) {
      return;
    }
    setFeil(null);
    onOpen?.();
    setModalAction('open');
  }, [disabled, loading, onOpen]);

  const handleConfirm = useCallback(async () => {
    try {
      setFeil(null);
      await Promise.resolve(onConfirm());
      closeModal();
    } catch (error) {
      setFeil(lagSlettArbeidsgiverFeilmelding(error, startrom));
    }
  }, [onConfirm, closeModal, startrom]);

  const handleCancel = useCallback(() => {
    if (loading) {
      return;
    }
    onCancel?.();
    closeModal();
  }, [loading, onCancel, closeModal]);

  const icon = useMemo(
    () =>
      variant === 'cross' ? (
        <XMarkIcon aria-hidden />
      ) : (
        <TrashIcon aria-hidden />
      ),
    [variant],
  );

  const buttonDisabled = !!loading || !!disabled;

  useEffect(() => {
    if (!modalAction) {
      return;
    }

    const modal = modalRef.current;
    const timer = setTimeout(() => {
      if (!modal) {
        setModalAction(null);
        return;
      }

      if (modalAction === 'open') {
        modal.showModal();
      } else {
        modal.close();
        onAfterClose?.();
      }

      setModalAction(null);
    }, 0);

    return () => clearTimeout(timer);
  }, [modalAction, onAfterClose]);

  const triggerElement = useMemo(() => {
    const trigger =
      variant === 'cross' ? (
        <Button
          type='button'
          size='xsmall'
          variant='tertiary'
          icon={icon}
          onClick={handleOpen}
          aria-label={
            triggerAriaLabel || triggerLabel || 'Fjern arbeidsgiver fra treffet'
          }
          aria-disabled={buttonDisabled || undefined}
          className={ariaDeaktivertKnappKlasse}
        />
      ) : (
        <Button
          type='button'
          size='small'
          variant='tertiary'
          icon={icon}
          onClick={handleOpen}
          aria-disabled={buttonDisabled || undefined}
          className={ariaDeaktivertKnappKlasse}
        >
          {triggerLabel || 'Slett'}
        </Button>
      );

    if (!renderTrigger) {
      return trigger;
    }

    return renderTrigger({
      button: trigger,
      open: handleOpen,
      disabled: buttonDisabled,
    });
  }, [
    renderTrigger,
    variant,
    icon,
    handleOpen,
    buttonDisabled,
    triggerAriaLabel,
    triggerLabel,
  ]);

  return (
    <>
      {triggerElement}
      <Modal
        ref={modalRef}
        // Dialogen ligger i en knapperad med whitespace-nowrap, så teksten må få bryte.
        className='whitespace-normal'
        header={{ heading: 'Slett arbeidsgiver' }}
      >
        <Modal.Body>
          {navn && (
            <BodyShort>
              Er du sikker på at du vil slette {navn} fra dette
              rekrutteringstreffet?
            </BodyShort>
          )}
          {/* Statusregionen står fast, slik at skjermlesere leser opp
              resultatet når hentingen av rommene er ferdig. Bare innholdet byttes. */}
          <div role='status'>
            {henterRom ? (
              <BodyShort size='small' className='mt-4'>
                Sjekker om noen jobbsøkere får nytt romnummer eller romnavn.
              </BodyShort>
            ) : (
              advarsel && (
                <InlineMessage status='warning' size='small' className='mt-4'>
                  {advarsel}
                </InlineMessage>
              )
            )}
          </div>
          {feil && (
            <Alert variant='error' role='alert' className='mt-4'>
              {feil}
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button
            type='button'
            data-color='danger'
            variant='primary'
            onClick={handleConfirm}
            loading={!!loading || !!henterRom}
            disabled={!!loading || !!henterRom}
          >
            Slett
          </Button>
          <Button
            type='button'
            variant='secondary'
            onClick={handleCancel}
            disabled={!!loading}
          >
            Avbryt
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default SlettArbeidsgiverModal;
