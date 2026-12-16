'use client';

import Utskriftsdialog, {
  Utskriftsseksjon,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/Utskriftsdialog';
import type { Hovedstatus } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummering';
import {
  type Arbeidsgiverregistrering,
  formaterPersonlinje,
  type Jobbsøkeroppsummering,
  type UvurdertInteresse,
  type Uvurdertstatus,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummeringPerJobbsøker';
import { PARTSOVERSKRIFT } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/notatvalg';
import { VURDERINGSETIKETT } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/vurderingOgOppfølging/vurderingsvalg';
import {
  BodyShort,
  Box,
  Heading,
  HStack,
  LocalAlert,
  Tag,
  type TagProps,
  VStack,
} from '@navikt/ds-react';
import { format, isValid, parseISO } from 'date-fns';
import { type FC, type ReactNode } from 'react';

const PERSONVERNTEKST = 'Inneholder personopplysninger. Makuleres etter bruk.';

const STATUSTEKST: Record<Hovedstatus, string> = {
  ...VURDERINGSETIKETT,
  IKKE_VURDERT: 'Ikke vurdert',
};

const STATUSFARGE: Record<Hovedstatus, TagProps['data-color']> = {
  AKTUELL: 'success',
  KANSKJE: 'warning',
  IKKE_AKTUELL: 'danger',
  IKKE_VURDERT: 'neutral',
};

const UVURDERT_TEKST: Record<Uvurdertstatus, string> = {
  MØTTE_IKKE_VURDERT: 'Møtte, ikke vurdert',
  ØNSKET_FIKK_IKKE_INTERVJU: 'Ønsket å møte, fikk ikke intervju',
  ØNSKET_IKKE_VURDERT: 'Ønsket å møte, ikke vurdert',
};

const formaterDato = (dato: string | null) => {
  if (!dato) return null;
  const tolket = parseISO(dato);
  return isValid(tolket) ? format(tolket, 'dd.MM.yyyy') : null;
};

const Personvernlinje: FC = () => (
  <BodyShort size='small' className='mt-4 hidden print:block'>
    {PERSONVERNTEKST}
  </BodyShort>
);

const Arbeidsgiverlinje: FC<{ children: ReactNode }> = ({ children }) => (
  <Box
    as='li'
    borderColor='neutral-subtle'
    borderWidth='1 0 0 0'
    paddingBlock='space-16 space-8'
    className='break-inside-avoid'
  >
    <VStack gap='space-8'>{children}</VStack>
  </Box>
);

const Arbeidsgiverstatus: FC<{
  navn: string;
  farge: TagProps['data-color'];
  tekst: string;
}> = ({ navn, farge, tekst }) => (
  <HStack gap='space-8' align='center' wrap>
    <BodyShort weight='semibold'>{navn}</BodyShort>
    <Tag size='small' variant='outline' data-color={farge}>
      {tekst}
    </Tag>
  </HStack>
);

const InteresseUtenVurdering: FC<{ interesse: UvurdertInteresse }> = ({
  interesse,
}) => (
  <Arbeidsgiverlinje>
    <Arbeidsgiverstatus
      navn={interesse.arbeidsgivernavn}
      farge='neutral'
      tekst={UVURDERT_TEKST[interesse.status]}
    />
  </Arbeidsgiverlinje>
);

const Registrering: FC<{ registrering: Arbeidsgiverregistrering }> = ({
  registrering,
}) => {
  const intervjudato = formaterDato(registrering.avtaltIntervjuDato);
  return (
    <Arbeidsgiverlinje>
      <Arbeidsgiverstatus
        navn={registrering.arbeidsgivernavn}
        farge={STATUSFARGE[registrering.status]}
        tekst={STATUSTEKST[registrering.status]}
      />
      {registrering.avtaltIntervju && (
        <BodyShort>2. intervju: {intervjudato ?? 'dato ikke satt'}</BodyShort>
      )}
      {registrering.jobbtilbud && <BodyShort>Har fått jobbtilbud</BodyShort>}
      {registrering.formidlet && <BodyShort>Formidlet</BodyShort>}
      {registrering.notater.map(({ part, tekster }) => (
        <BodyShort key={part}>
          {PARTSOVERSKRIFT[part]}: {tekster.join(', ')}
        </BodyShort>
      ))}
    </Arbeidsgiverlinje>
  );
};

const Jobbsøkerside: FC<{ jobbsøker: Jobbsøkeroppsummering }> = ({
  jobbsøker,
}) => {
  const { sum } = jobbsøker;

  return (
    <Utskriftsseksjon
      headingId={`utskrift-jobbsoker-${jobbsøker.personTreffId}`}
      tittel={formaterPersonlinje(jobbsøker)}
      tittelSpacing={false}
    >
      <VStack gap='space-12' marginBlock='space-8 space-0'>
        <HStack
          as='ul'
          gap='space-4 space-16'
          wrap
          aria-label='Sum vurderinger'
          className='m-0 list-none p-0'
        >
          <BodyShort as='li'>Aktuell: {sum.aktuell}</BodyShort>
          <BodyShort as='li'>Kanskje: {sum.kanskje}</BodyShort>
          <BodyShort as='li'>Ikke aktuell: {sum.ikkeAktuell}</BodyShort>
          <BodyShort as='li'>2. intervju: {sum.avtaltIntervju}</BodyShort>
        </HStack>
        {jobbsøker.registreringer.length === 0 &&
        jobbsøker.interesserUtenVurdering.length === 0 ? (
          <BodyShort>Ingen vurderinger registrert</BodyShort>
        ) : (
          <VStack
            as='ul'
            gap='space-16'
            aria-label={`Vurderinger av ${jobbsøker.navn}`}
            className='m-0 list-none p-0'
          >
            {jobbsøker.registreringer.map((registrering) => (
              <Registrering
                key={registrering.arbeidsgiverTreffId}
                registrering={registrering}
              />
            ))}
            {jobbsøker.interesserUtenVurdering.map((interesse) => (
              <InteresseUtenVurdering
                key={interesse.arbeidsgiverTreffId}
                interesse={interesse}
              />
            ))}
          </VStack>
        )}
      </VStack>
      <Personvernlinje />
    </Utskriftsseksjon>
  );
};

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
    <VStack gap='space-16' marginBlock='space-0 space-16'>
      <LocalAlert as='div' status='warning' className='print:hidden'>
        <LocalAlert.Content>{PERSONVERNTEKST}</LocalAlert.Content>
      </LocalAlert>
      {formidlingerFeil && (
        <LocalAlert as='div' status='warning'>
          <LocalAlert.Content>
            Klarte ikke å hente formidlinger. Formidlinger kan mangle.
          </LocalAlert.Content>
        </LocalAlert>
      )}
    </VStack>
    <Heading level='1' size='medium' spacing className='hidden print:block'>
      Oppsummering etter rekrutteringstreff
    </Heading>
    {jobbsøker && <Jobbsøkerside jobbsøker={jobbsøker} />}
  </Utskriftsdialog>
);

export default OppsummeringPerJobbsøkerUtskrift;
