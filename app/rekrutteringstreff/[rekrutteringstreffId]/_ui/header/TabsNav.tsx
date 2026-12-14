'use client';

import { RekrutteringstreffTabs } from '../Rekrutteringstreff';
import { useTreffgjennomføringFane } from '../treffgjennomføring/navigasjon/useTreffgjennomføringFane';
import { useRekrutteringstreffData } from '../useRekrutteringstreffData';
import { useRekrutteringstreffArbeidsgivere } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/useArbeidsgivere';
import { useFormidlinger } from '@/app/api/rekrutteringstreff/[...slug]/formidling/useFormidlinger';
import { useJobbsøkere } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import { useRekrutteringstreffContext } from '@/app/rekrutteringstreff/_providers/RekrutteringstreffContext';
import { RekrutteringstreffStatus } from '@/app/rekrutteringstreff/_types/constants';
import { RekbisError } from '@/util/rekbisError';
import { Tabs } from '@navikt/ds-react';
import { FC } from 'react';

interface TabsNavProps {
  visKunOmTreffetOgFormidlinger?: boolean;
}

const TabsNav: FC<TabsNavProps> = ({
  visKunOmTreffetOgFormidlinger = false,
}) => {
  const { rekrutteringstreffId } = useRekrutteringstreffContext();
  const { treff } = useRekrutteringstreffData();
  const erUtkast = treff?.status === RekrutteringstreffStatus.UTKAST;
  const { data: jobbsøkereData } = useJobbsøkere(rekrutteringstreffId);
  const jobbsøkereAntall = jobbsøkereData?.totalt ?? 0;
  const { data: arbeidsgivere } =
    useRekrutteringstreffArbeidsgivere(rekrutteringstreffId);
  const arbeidsgivereAntall = arbeidsgivere?.length ?? 0;

  const { data: formidlinger, error: formidlingerError } =
    useFormidlinger(rekrutteringstreffId);
  const formidlingerAntall = formidlinger?.length ?? 0;
  const manglerFormidlingstilgang =
    formidlingerError instanceof RekbisError &&
    formidlingerError.statuskode === 403;
  const visFormidlinger = !manglerFormidlingstilgang;
  const { visTreffgjennomføring } = useTreffgjennomføringFane();

  return (
    <>
      <Tabs.Tab value={RekrutteringstreffTabs.OM_TREFFET} label='Om treffet' />
      {!visKunOmTreffetOgFormidlinger && (
        <Tabs.Tab
          value={RekrutteringstreffTabs.JOBBSØKERE}
          label={`Jobbsøkere (${jobbsøkereAntall})`}
        />
      )}
      {!visKunOmTreffetOgFormidlinger && !erUtkast && (
        <Tabs.Tab
          value={RekrutteringstreffTabs.ARBEIDSGIVERE}
          label={`Arbeidsgivere (${arbeidsgivereAntall})`}
        />
      )}
      {!erUtkast && !visKunOmTreffetOgFormidlinger && visTreffgjennomføring && (
        <Tabs.Tab
          value={RekrutteringstreffTabs.TREFFGJENNOMFØRING}
          label='Treffgjennomføring og oppfølging'
        />
      )}
      {!erUtkast && visFormidlinger && (
        <Tabs.Tab
          value={RekrutteringstreffTabs.FORMIDLINGER}
          label={`Formidlinger (${formidlingerAntall})`}
        />
      )}
      {!erUtkast && !visKunOmTreffetOgFormidlinger && (
        <Tabs.Tab value={RekrutteringstreffTabs.HENDELSER} label='Hendelser' />
      )}
    </>
  );
};

export default TabsNav;
