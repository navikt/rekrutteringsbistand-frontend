'use client';

import type { Hovedstatus } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/oppsummering/lagOppsummering';
import type {
  Arbeidsgiverregistrering,
  Uvurdertstatus,
  Vurderingssum,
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
  SATT_OPP_IKKE_VURDERT: 'Satt opp til intervju, ikke vurdert',
  ØNSKET_FIKK_IKKE_INTERVJU: 'Ønsket å møte, fikk ikke intervju',
  ØNSKET_IKKE_VURDERT: 'Ønsket å møte, ikke vurdert',
};

const formaterDato = (dato: string | null) => {
  if (!dato) return null;
  const tolket = parseISO(dato);
  return isValid(tolket) ? format(tolket, 'dd.MM.yyyy') : null;
};

/** Personvernvarsel på skjermen, varsel om manglende formidlinger og overskriften på utskriften. */
export const Utskriftstopp: FC<{ formidlingerFeil: boolean }> = ({
  formidlingerFeil,
}) => (
  <>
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
  </>
);

export const Personvernlinje: FC = () => (
  <BodyShort size='small' className='mt-4 hidden print:block'>
    {PERSONVERNTEKST}
  </BodyShort>
);

export const Summelinje: FC<{ sum: Vurderingssum; visFormidlet?: boolean }> = ({
  sum,
  visFormidlet = false,
}) => (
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
    {visFormidlet && <BodyShort as='li'>Formidlet: {sum.formidlet}</BodyShort>}
  </HStack>
);

/** Liste over registreringene, med tydelig skille mellom hver. */
export const Registreringsliste: FC<{
  etikett: string;
  children: ReactNode;
}> = ({ etikett, children }) => (
  <VStack
    as='ul'
    gap='space-16'
    aria-label={etikett}
    className='m-0 list-none p-0'
  >
    {children}
  </VStack>
);

const Registreringslinje: FC<{ children: ReactNode }> = ({ children }) => (
  <Box
    as='li'
    borderColor='neutral'
    borderWidth='2 0 0 0'
    paddingBlock='space-16 space-8'
    className='break-inside-avoid'
  >
    <VStack gap='space-8'>{children}</VStack>
  </Box>
);

const Statuslinje: FC<{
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

/** Én interesse eller ett intervju uten vurdering. `navn` er arbeidsgiveren eller jobbsøkeren. */
export const InteresseUtenVurdering: FC<{
  navn: string;
  status: Uvurdertstatus;
}> = ({ navn, status }) => (
  <Registreringslinje>
    <Statuslinje navn={navn} farge='neutral' tekst={UVURDERT_TEKST[status]} />
  </Registreringslinje>
);

/** Én vurdering eller formidling. `navn` er arbeidsgiveren eller jobbsøkeren. */
export const Registrering: FC<{
  navn: string;
  registrering: Arbeidsgiverregistrering;
}> = ({ navn, registrering }) => {
  const intervjudato = formaterDato(registrering.avtaltIntervjuDato);
  return (
    <Registreringslinje>
      <Statuslinje
        navn={navn}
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
    </Registreringslinje>
  );
};
