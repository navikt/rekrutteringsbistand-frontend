'use client';

import { aktuellForTreffStatusTekst } from './AktuellForTreffStatusTag';
import JobbsøkerModalUtvalg from './JobbsøkerModalUtvalg';
import {
  type MassehandlingJobbsøker,
  kanUtføreMassehandling,
  oppdaterMasseutvalg,
  utelattBegrunnelse,
} from './massehandlinger';
import { endreAktuellForTreffStatus } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/endreAktuellForTreffStatus';
import { slettJobbsøker } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/mutations';
import { AktuellForTreffStatus } from '@/app/rekrutteringstreff/_types/constants';
import { RekbisError } from '@/util/rekbisError';
import { Button, Dialog, Select } from '@navikt/ds-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
  handling: 'status' | 'slett';
  treffId: string;
  jobbsøkere: MassehandlingJobbsøker[];
  kanUtføre: boolean;
  kontrollerTreff: () => Promise<boolean>;
  onClose: () => void;
  onFerdig: (vellykkedeIder: string[], oppdaterCache: boolean) => Promise<void>;
}

export default function JobbsøkerMassehandlingDialog({
  handling,
  treffId,
  jobbsøkere,
  kanUtføre,
  kontrollerTreff,
  onClose,
  onFerdig,
}: Props) {
  const [utvalg, setUtvalg] = useState(jobbsøkere);
  const [nyStatus, setNyStatus] = useState<AktuellForTreffStatus | ''>('');
  const [resultater, setResultater] = useState<Record<string, string>>({});
  const [vellykkede, setVellykkede] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const pågår = useRef(false);
  const aktiv = useRef(kanUtføre);
  useEffect(() => {
    aktiv.current = kanUtføre;
    return () => {
      aktiv.current = false;
    };
  }, [kanUtføre]);
  const erSlett = handling === 'slett';
  const venter = utvalg.filter((j) => !vellykkede.includes(j.personTreffId));
  const tillatte = venter.filter((j) => kanUtføreMassehandling(handling, j));
  const harResultater = Object.keys(resultater).length > 0;
  const tittel = erSlett ? 'Slett markerte jobbsøkere' : 'Endre intern status';
  const fjernJobbsøker = (id: string) => {
    if (pågår.current) return;
    setUtvalg((forrige) => forrige.filter((j) => j.personTreffId !== id));
  };

  const utfør = async () => {
    if (
      pågår.current ||
      !kanUtføre ||
      tillatte.length === 0 ||
      (!erSlett && !nyStatus)
    )
      return;
    pågår.current = true;
    setLoading(true);
    setMelding(null);
    try {
      const oppdaterte = await oppdaterMasseutvalg(treffId, venter);
      setUtvalg((forrige) =>
        forrige.map(
          (j) =>
            oppdaterte.find((ny) => ny.personTreffId === j.personTreffId) ?? j,
        ),
      );
      const oppdaterteTillatte = oppdaterte.filter((j) =>
        kanUtføreMassehandling(handling, j),
      );
      if (
        oppdaterteTillatte.length !== tillatte.length ||
        oppdaterteTillatte.some(
          (j) => !tillatte.some((t) => t.personTreffId === j.personTreffId),
        )
      ) {
        setMelding(
          'Utvalget har endret seg. Kontroller listen og bekreft på nytt.',
        );
        return;
      }

      const nyeResultater: Record<string, string> = {};
      const nyeVellykkede: string[] = [];
      if (!(await kontrollerTreff()) || !aktiv.current) {
        setMelding(
          'Treffets status eller tilgangen er endret. Ingen nye handlinger ble sendt.',
        );
        return;
      }
      let stopp = false;
      let harSendtSkrivekall = false;
      for (const jobbsøker of oppdaterte) {
        const id = jobbsøker.personTreffId;
        if (!kanUtføreMassehandling(handling, jobbsøker)) {
          nyeResultater[id] = utelattBegrunnelse(jobbsøker);
        } else if (stopp || !aktiv.current) {
          nyeResultater[id] = 'Ikke forsøkt: tilgangen må kontrolleres.';
        } else if (!erSlett && jobbsøker.aktuellForTreffStatus === nyStatus) {
          nyeVellykkede.push(id);
          nyeResultater[id] = 'Har allerede valgt intern status.';
        } else {
          try {
            harSendtSkrivekall = true;
            if (erSlett) {
              await slettJobbsøker(treffId, id);
            } else if (nyStatus) {
              await endreAktuellForTreffStatus(treffId, id, nyStatus);
            }
            nyeVellykkede.push(id);
            nyeResultater[id] = erSlett
              ? 'Slettet fra treffet.'
              : 'Intern status er oppdatert.';
          } catch (error) {
            const feil = RekbisError.ensure(error);
            stopp = feil.statuskode === 401 || feil.statuskode === 403;
            nyeResultater[id] = stopp
              ? 'Kunne ikke utføre handlingen: du mangler tilgang.'
              : feil.statuskode === 422 && erSlett
                ? 'Kunne ikke slette: statusen er endret eller jobbsøkeren har registreringer.'
                : feil.statuskode === 404
                  ? 'Kunne ikke utføre handlingen: jobbsøkeren finnes ikke lenger på treffet.'
                  : 'Kunne ikke bekrefte resultatet. Kontroller status før du prøver igjen.';
          }
        }
      }
      setResultater((forrige) => ({ ...forrige, ...nyeResultater }));
      setVellykkede((forrige) => [...forrige, ...nyeVellykkede]);
      try {
        await onFerdig(nyeVellykkede, harSendtSkrivekall);
        if (!erSlett && nyeVellykkede.length === venter.length) {
          onClose();
        }
      } catch (error) {
        RekbisError.ensure(error);
        setMelding(
          'Resultatene er vist nedenfor, men listen kunne ikke oppdateres. Last siden på nytt.',
        );
      }
    } catch (error) {
      RekbisError.ensure(error);
      setMelding(
        'Kunne ikke kontrollere utvalget. Ingen nye handlinger ble sendt. Prøv igjen.',
      );
    } finally {
      pågår.current = false;
      setLoading(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pågår.current) onClose();
      }}
    >
      <Dialog.Popup width='medium' closeOnOutsideClick={!loading}>
        <Dialog.Header withClosebutton={!loading}>
          <Dialog.Title>{tittel}</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          <div className='flex flex-col gap-4'>
            <p>
              {tillatte.length} av {venter.length} gjenstående markerte
              jobbsøkere kan {erSlett ? 'slettes' : 'få endret intern status'}.
              {erSlett &&
                ' De fjernes bare fra dette treffet. Inviterte jobbsøkere kan ikke slettes.'}
            </p>
            {!erSlett && (
              <Select
                label='Ny intern status'
                value={nyStatus}
                disabled={loading || harResultater}
                onChange={(e) => {
                  const status = Object.values(AktuellForTreffStatus).find(
                    (s) => s === e.target.value,
                  );
                  setNyStatus(status ?? '');
                }}
              >
                <option value=''>Velg intern status</option>
                {Object.values(AktuellForTreffStatus).map((status) => (
                  <option key={status} value={status}>
                    {aktuellForTreffStatusTekst[status]}
                  </option>
                ))}
              </Select>
            )}
            {!kanUtføre && (
              <p role='alert'>
                Treffets status er endret. Handlingen kan ikke utføres.
              </p>
            )}
            {melding && <p role='alert'>{melding}</p>}
            <div aria-live='polite' aria-atomic='true'>
              {harResultater && (
                <p>
                  {vellykkede.length} av {utvalg.length} er fullført.
                </p>
              )}
            </div>
            <JobbsøkerModalUtvalg
              tittel={
                erSlett
                  ? 'Disse jobbsøkerne blir slettet'
                  : 'Disse jobbsøkerne får endret intern status'
              }
              jobbsøkere={utvalg.filter(
                (j) =>
                  vellykkede.includes(j.personTreffId) ||
                  kanUtføreMassehandling(handling, j),
              )}
              onFjern={fjernJobbsøker}
              disabled={loading}
              erFullført={(j) => vellykkede.includes(j.personTreffId)}
              beskrivelse={(j) => resultater[j.personTreffId]}
            />
            <JobbsøkerModalUtvalg
              tittel='Disse jobbsøkerne blir utelatt'
              jobbsøkere={utvalg.filter(
                (j) =>
                  !vellykkede.includes(j.personTreffId) &&
                  !kanUtføreMassehandling(handling, j),
              )}
              onFjern={fjernJobbsøker}
              disabled={loading}
              beskrivelse={utelattBegrunnelse}
            />
          </div>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            data-color={erSlett ? 'danger' : 'accent'}
            loading={loading}
            disabled={
              !kanUtføre || tillatte.length === 0 || (!erSlett && !nyStatus)
            }
            onClick={() => void utfør()}
          >
            {harResultater
              ? 'Prøv igjen for gjenstående'
              : erSlett
                ? `Slett ${tillatte.length} ${tillatte.length === 1 ? 'jobbsøker' : 'jobbsøkere'}`
                : 'Lagre intern status'}
          </Button>
          <Button variant='secondary' disabled={loading} onClick={onClose}>
            {harResultater ? 'Lukk' : 'Avbryt'}
          </Button>
        </Dialog.Footer>
      </Dialog.Popup>
    </Dialog>
  );
}
