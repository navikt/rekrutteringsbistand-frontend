'use client';

import FormidlingKandidater from './FormidlingKandidater';
import { useStillingsContext } from '@/app/stilling/[stillingsId]/StillingsContext';
import Stillingsbanner from '@/app/stilling/[stillingsId]/_ui/Stillingsbanner';
import OmStillingen from '@/app/stilling/[stillingsId]/_ui/om-stillingen/OmStillingen';
import StillingHandlinger from '@/app/stilling/[stillingsId]/_ui/stilling-handlinger/StillingHandlinger';
import Fanepanel from '@/components/layout/Fanepanel';
import PanelHeader from '@/components/layout/PanelHeader';
import SideInnhold from '@/components/layout/SideInnhold';
import SideLayout from '@/components/layout/SideLayout';
import { Roller } from '@/components/tilgangskontroll/roller';
import { useApplikasjonContext } from '@/providers/ApplikasjonContext';
import { Tabs } from '@navikt/ds-react';

export default function VisFormidling() {
  const { erEier } = useStillingsContext();
  const { harRolle } = useApplikasjonContext();

  return (
    <Tabs defaultValue='omStillingen'>
      <SideLayout
        header={
          <PanelHeader>
            <PanelHeader.Section
              tabs={
                <>
                  <Stillingsbanner />
                  <Tabs.List>
                    <Tabs.Tab value='omStillingen' label='Om stillingen' />
                    {erEier &&
                      harRolle([
                        Roller.AD_GRUPPE_REKRUTTERINGSBISTAND_ARBEIDSGIVERRETTET,
                      ]) && <Tabs.Tab value='kandidater' label='Jobbsøkere' />}
                  </Tabs.List>
                </>
              }
              actionsRight={<StillingHandlinger />}
            />
          </PanelHeader>
        }
      >
        <SideInnhold>
          <Fanepanel value='omStillingen'>
            <OmStillingen />
          </Fanepanel>
          {erEier &&
            harRolle([
              Roller.AD_GRUPPE_REKRUTTERINGSBISTAND_ARBEIDSGIVERRETTET,
            ]) && (
              <Fanepanel value='kandidater'>
                <FormidlingKandidater />
              </Fanepanel>
            )}
        </SideInnhold>
      </SideLayout>
    </Tabs>
  );
}
