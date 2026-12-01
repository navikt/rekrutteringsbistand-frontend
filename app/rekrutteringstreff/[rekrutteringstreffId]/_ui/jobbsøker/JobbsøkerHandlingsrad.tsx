'use client';

import { useJobbsøkerValg } from './JobbsøkerValgContext';
import LeggTilJobbsøkerKnapp from './LeggTilJobbsøkerKnapp';
import {
  erValgbarJobbsøker,
  kanBrukeMassehandlinger,
  kanInviteresEllerSlettes,
} from './erValgbarJobbsøker';
import { useJobbsøkerSøkContext } from './filter/JobbsøkerSøkContext';
import { Massehandling } from './massehandlinger';
import { JobbsøkerSøkTreffDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkerSøk';
import { RekrutteringstreffStatusType } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import { RekrutteringstreffStatus } from '@/app/rekrutteringstreff/_types/constants';
import MarkerAllePåSiden from '@/components/MarkerteKandidater/MarkerAllePåSiden';
import Markeringsrad from '@/components/MarkerteKandidater/Markeringsrad';
import LitenPaginering from '@/components/paginering/LitenPaginering';
import { BodyShort, Button, Select } from '@navikt/ds-react';

interface Props {
  jobbsøkere: JobbsøkerSøkTreffDTO[];
  side: number;
  totalt: number;
  antallSkjulte: number;
  antallSlettede: number;
  treffStatus: RekrutteringstreffStatusType | undefined;
  onÅpneHandling: (handling: Massehandling) => void;
  forbereder: Massehandling | null;
}

export default function JobbsøkerHandlingsrad({
  jobbsøkere,
  side,
  totalt,
  antallSkjulte,
  antallSlettede,
  treffStatus,
  onÅpneHandling,
  forbereder,
}: Props) {
  const { antallPerSide, setAntallPerSide, setSide } = useJobbsøkerSøkContext();
  const { valgteJobbsøkere, markerFlere, fjernAlleValg } = useJobbsøkerValg();

  const fraAntall = totalt === 0 ? 0 : (side - 1) * antallPerSide + 1;
  const tilAntall = totalt === 0 ? 0 : side * antallPerSide;

  const valgbareJobbsøkere = jobbsøkere.filter(erValgbarJobbsøker);
  const valgteSomIkkeErInvitert = valgteJobbsøkere.filter(
    kanInviteresEllerSlettes,
  );

  const erPublisert = treffStatus === RekrutteringstreffStatus.PUBLISERT;
  const visMassehandlinger = kanBrukeMassehandlinger(treffStatus);

  return (
    <div className='flex flex-wrap items-center justify-between gap-2'>
      <Markeringsrad>
        {visMassehandlinger && (
          <MarkerAllePåSiden
            valgbareIder={valgbareJobbsøkere.map((j) => j.personTreffId)}
            markerteIder={valgteJobbsøkere.map((j) => j.personTreffId)}
            onMarkerAlle={() => markerFlere(valgbareJobbsøkere)}
            onFjernAlle={fjernAlleValg}
          />
        )}
        <LeggTilJobbsøkerKnapp størrelse={'small'} />
        {visMassehandlinger && (
          <>
            <Button
              size='small'
              disabled={
                !erPublisert ||
                valgteSomIkkeErInvitert.length === 0 ||
                forbereder !== null
              }
              loading={forbereder === 'inviter'}
              onClick={() => onÅpneHandling('inviter')}
            >
              Inviter ({valgteSomIkkeErInvitert.length})
            </Button>
            <Button
              size='small'
              variant='secondary'
              disabled={valgteJobbsøkere.length === 0 || forbereder !== null}
              loading={forbereder === 'status'}
              onClick={() => onÅpneHandling('status')}
            >
              Endre intern status ({valgteJobbsøkere.length})
            </Button>
            <Button
              size='small'
              variant='secondary'
              data-color='danger'
              disabled={
                valgteSomIkkeErInvitert.length === 0 || forbereder !== null
              }
              loading={forbereder === 'slett'}
              onClick={() => onÅpneHandling('slett')}
            >
              Slett ({valgteSomIkkeErInvitert.length})
            </Button>
            {!erPublisert && (
              <BodyShort size='small'>
                Publiser treffet før du sender invitasjoner.
              </BodyShort>
            )}
          </>
        )}
        <div className='flex gap-4 text-sm text-gray-400'>
          <span>
            Skjulte: <strong>{antallSkjulte}</strong>
          </span>
          <span>
            Slettede: <strong>{antallSlettede}</strong>
          </span>
        </div>
      </Markeringsrad>
      <div className='flex items-center gap-1'>
        <BodyShort>Antall per side </BodyShort>
        <Select
          className='mr-4'
          size='small'
          hideLabel
          label='Antall per side'
          value={String(antallPerSide)}
          onChange={(e) => setAntallPerSide(Number(e.target.value))}
        >
          {['25', '50', '75', '100'].map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </Select>
        <LitenPaginering
          fraAntall={fraAntall}
          tilAntall={tilAntall}
          total={totalt}
          side={side}
          setSide={setSide}
        />
      </div>
    </div>
  );
}
