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
import type { Arbeidsgiverdetaljer } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagArbeidsgiverdetaljer';
import { formaterPersonlinje } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummeringPerJobbsøker';
import { BodyShort, VStack } from '@navikt/ds-react';
import { type FC } from 'react';

const Arbeidsgiverside: FC<{ arbeidsgiver: Arbeidsgiverdetaljer }> = ({
  arbeidsgiver,
}) => (
  <Utskriftsseksjon
    headingId={`utskrift-arbeidsgiver-${arbeidsgiver.arbeidsgiverTreffId}`}
    tittel={arbeidsgiver.navn}
    tittelSpacing={false}
  >
    <VStack gap='space-12' marginBlock='space-8 space-0'>
      <Summelinje sum={arbeidsgiver.sum} visFormidlet />
      {arbeidsgiver.registreringer.length === 0 &&
      arbeidsgiver.interesserUtenVurdering.length === 0 ? (
        <BodyShort>Ingen vurderinger registrert</BodyShort>
      ) : (
        <Registreringsliste etikett={`Vurderinger hos ${arbeidsgiver.navn}`}>
          {arbeidsgiver.registreringer.map((jobbsøker) => (
            <Registrering
              key={jobbsøker.personTreffId}
              navn={formaterPersonlinje(jobbsøker)}
              registrering={jobbsøker.registrering}
            />
          ))}
          {arbeidsgiver.interesserUtenVurdering.map((jobbsøker) => (
            <InteresseUtenVurdering
              key={jobbsøker.personTreffId}
              navn={formaterPersonlinje(jobbsøker)}
              status={jobbsøker.status}
            />
          ))}
        </Registreringsliste>
      )}
    </VStack>
    <Personvernlinje />
  </Utskriftsseksjon>
);

interface Props {
  /** Arbeidsgiveren som skal vises. Dialogen er lukket når verdien er null. */
  arbeidsgiver: Arbeidsgiverdetaljer | null;
  åpen: boolean;
  onLukk: () => void;
  formidlingerFeil: boolean;
}

/**
 * Forhåndsvisning og utskrift av oppsummeringen for én arbeidsgiver, til bruk
 * når veilederen følger opp arbeidsgiveren etter treffet.
 */
const OppsummeringPerArbeidsgiverUtskrift: FC<Props> = ({
  arbeidsgiver,
  åpen,
  onLukk,
  formidlingerFeil,
}) => (
  <Utskriftsdialog
    åpen={åpen && arbeidsgiver !== null}
    tittel={
      arbeidsgiver ? `Oppsummering for ${arbeidsgiver.navn}` : 'Oppsummering'
    }
    dokumenttittel='Oppsummering-arbeidsgiver'
    sidestil='@page { size: portrait; margin: 12mm; }'
    onLukk={onLukk}
  >
    <Utskriftstopp formidlingerFeil={formidlingerFeil} />
    {arbeidsgiver && <Arbeidsgiverside arbeidsgiver={arbeidsgiver} />}
  </Utskriftsdialog>
);

export default OppsummeringPerArbeidsgiverUtskrift;
