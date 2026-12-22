'use client';
import { useJobbsøkereForOppmøte } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkereForOppmøte';
import DatagrunnlagFeil from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/DatagrunnlagFeil';
import Feilvarsel from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/Feilvarsel';
import { lagNavnvisning } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';
import {
  lagRomvisning,
  lagStartromoppslag,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/romvisning';
import type {
  StegBasisProps,
  StegLagringProps,
  StegNavigasjonProps,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/treffgjennomføringStegProps';
import { useRapporterLagringsstatus } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/useRapporterLagringsstatus';
import Stegnavigasjon from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/navigasjon/Stegnavigasjon';
import DeltakendeArbeidsgivere from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppmøte/DeltakendeArbeidsgivere';
import Oppmøteliste from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppmøte/Oppmøteliste';
import { useOppmøteAutolagring } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppmøte/useOppmøteAutolagring';
import SWRLaster from '@/components/SWRLaster';
import { HGrid, VStack } from '@navikt/ds-react';
import { FC, useState } from 'react';

type Props = StegBasisProps &
  StegLagringProps &
  Pick<StegNavigasjonProps, 'onNeste' | 'nesteErLåstOpp'> & {
    nesteknappTekst: string;
    erWorkOp: boolean;
  };

const Oppmøte: FC<Props> = ({
  rekrutteringstreffId,
  treffgjennomføring,
  arbeidsgivere,
  oppdatering,
  onLagringsstatusEndret,
  onNeste,
  nesteErLåstOpp,
  nesteknappTekst,
  erWorkOp,
}) => {
  const [side, setSide] = useState(1);
  const jobbsøkereHook = useJobbsøkereForOppmøte(rekrutteringstreffId, side);
  const {
    treffgjennomføringForVisning,
    erOppmøteVentende,
    feilForOppmøte,
    harLagringsfeil,
    harVentendeLagring,
    statusmelding,
    lagreOppmøte,
  } = useOppmøteAutolagring({
    rekrutteringstreffId,
    treffgjennomføring,
    oppdatering,
  });

  const visNavn = lagNavnvisning(treffgjennomføringForVisning);

  const antallMøtt = treffgjennomføringForVisning.oppmøte.length;

  useRapporterLagringsstatus(harVentendeLagring, onLagringsstatusEndret);

  return (
    <VStack gap='space-32'>
      <Stegnavigasjon
        neste={{
          onClick: onNeste,
          tekst: nesteknappTekst,
          deaktivert:
            harVentendeLagring ||
            (!nesteErLåstOpp &&
              (antallMøtt === 0 || arbeidsgivere.length === 0)),
        }}
      />

      <HGrid columns={{ xs: 1, lg: 2 }} gap='space-24'>
        <SWRLaster
          hooks={[jobbsøkereHook]}
          egenFeilmelding={() => (
            <DatagrunnlagFeil
              henter={jobbsøkereHook.isValidating}
              onHentPåNytt={() => void jobbsøkereHook.mutate()}
            />
          )}
        >
          {(data) => (
            <Oppmøteliste
              jobbsøkere={data.jobbsøkere}
              side={data.side}
              onSidebytte={setSide}
              treffgjennomføring={treffgjennomføringForVisning}
              erWorkOp={erWorkOp}
              antallMøtt={antallMøtt}
              antallPåmeldte={data.totalt}
              visNavn={visNavn}
              lagrer={harVentendeLagring}
              feil={harLagringsfeil}
              statusmelding={statusmelding}
              erOppmøteVentende={erOppmøteVentende}
              feilForOppmøte={feilForOppmøte}
              onToggleOppmøte={(personTreffId, navn, skalMøte) =>
                lagreOppmøte(personTreffId, skalMøte, navn)
              }
            />
          )}
        </SWRLaster>
        <DeltakendeArbeidsgivere
          arbeidsgivere={arbeidsgivere}
          romvisning={lagRomvisning(treffgjennomføringForVisning.rom)}
          startrom={
            erWorkOp
              ? lagStartromoppslag(
                  treffgjennomføringForVisning.arbeidsgiverRekkefølge,
                )
              : undefined
          }
        />
      </HGrid>

      {harLagringsfeil && (
        <Feilvarsel>
          Én eller flere oppmøteendringer kunne ikke bekreftes. Se meldingene
          ved de berørte jobbsøkerne og kontroller oppmøtet.
        </Feilvarsel>
      )}
    </VStack>
  );
};

export default Oppmøte;
