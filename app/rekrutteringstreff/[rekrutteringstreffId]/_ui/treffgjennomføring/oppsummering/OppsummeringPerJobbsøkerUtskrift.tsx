'use client';

import Utskriftsdialog, {
  Utskriftsseksjon,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/Utskriftsdialog';
import {
  InteresseUtenVurdering,
  Personvernlinje,
  Registrering,
  Registreringsliste,
  Summelinje,
  Utskriftstopp,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/Oppsummeringsdeler';
import {
  formaterPersonlinje,
  type Jobbsøkeroppsummering,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummeringPerJobbsøker';
import { BodyShort, VStack } from '@navikt/ds-react';
import { type FC } from 'react';

const Jobbsøkerside: FC<{ jobbsøker: Jobbsøkeroppsummering }> = ({
  jobbsøker,
}) => (
  <Utskriftsseksjon
    headingId={`utskrift-jobbsoker-${jobbsøker.personTreffId}`}
    tittel={formaterPersonlinje(jobbsøker)}
    tittelSpacing={false}
  >
    <VStack gap='space-12' marginBlock='space-8 space-0'>
      <Summelinje sum={jobbsøker.sum} />
      {jobbsøker.registreringer.length === 0 &&
      jobbsøker.interesserUtenVurdering.length === 0 ? (
        <BodyShort>Ingen vurderinger registrert</BodyShort>
      ) : (
        <Registreringsliste etikett={`Vurderinger av ${jobbsøker.navn}`}>
          {jobbsøker.registreringer.map((registrering) => (
            <Registrering
              key={registrering.arbeidsgiverTreffId}
              navn={registrering.arbeidsgivernavn}
              registrering={registrering}
            />
          ))}
          {jobbsøker.interesserUtenVurdering.map((interesse) => (
            <InteresseUtenVurdering
              key={interesse.arbeidsgiverTreffId}
              navn={interesse.arbeidsgivernavn}
              status={interesse.status}
            />
          ))}
        </Registreringsliste>
      )}
    </VStack>
    <Personvernlinje />
  </Utskriftsseksjon>
);

interface Props {
  /** Jobbsøkeren som skal vises. Dialogen er lukket når verdien er null. */
  jobbsøker: Jobbsøkeroppsummering | null;
  åpen: boolean;
  onLukk: () => void;
  formidlingerFeil: boolean;
}

/**
 * Forhåndsvisning og utskrift av oppsummeringen for én jobbsøker, til bruk
 * når veilederen følger opp jobbsøkeren etter treffet.
 */
const OppsummeringPerJobbsøkerUtskrift: FC<Props> = ({
  jobbsøker,
  åpen,
  onLukk,
  formidlingerFeil,
}) => (
  <Utskriftsdialog
    åpen={åpen && jobbsøker !== null}
    tittel={
      jobbsøker
        ? `Oppsummering for ${formaterPersonlinje(jobbsøker)}`
        : 'Oppsummering'
    }
    dokumenttittel='Oppsummering-jobbsoker'
    sidestil='@page { size: portrait; margin: 12mm; }'
    onLukk={onLukk}
  >
    <Utskriftstopp formidlingerFeil={formidlingerFeil} />
    {jobbsøker && <Jobbsøkerside jobbsøker={jobbsøker} />}
  </Utskriftsdialog>
);

export default OppsummeringPerJobbsøkerUtskrift;
