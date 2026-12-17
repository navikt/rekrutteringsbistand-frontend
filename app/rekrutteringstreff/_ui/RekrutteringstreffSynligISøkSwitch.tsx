'use client';

import { oppdaterRekrutteringstreff } from '@/app/api/rekrutteringstreff/[...slug]/mutations';
import { RekrutteringstreffUtenHendelserDTO } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import SynligISøkInfo from '@/app/rekrutteringstreff/_ui/SynligISøkInfo';
import { Alert, HelpText, HStack, Switch } from '@navikt/ds-react';
import { FC, useId, useState } from 'react';

interface Props {
  rekrutteringstreff: RekrutteringstreffUtenHendelserDTO;
  onOppdatert: () => Promise<unknown>;
}

const RekrutteringstreffSynligISøkSwitch: FC<Props> = ({
  rekrutteringstreff,
  onOppdatert,
}) => {
  const [lagrer, setLagrer] = useState(false);
  const [feil, setFeil] = useState<string | null>(null);

  const hjelpetekstId = useId();

  const endre = async (synligISøk: boolean) => {
    setLagrer(true);
    setFeil(null);
    try {
      const {
        id,
        tittel,
        beskrivelse,
        fraTid,
        tilTid,
        svarfrist,
        gateadresse,
        postnummer,
        poststed,
        kommune,
        kommunenummer,
        fylke,
        fylkesnummer,
      } = rekrutteringstreff;
      await oppdaterRekrutteringstreff(id, {
        tittel,
        beskrivelse,
        fraTid,
        tilTid,
        svarfrist,
        gateadresse,
        postnummer,
        poststed,
        kommune,
        kommunenummer,
        fylke,
        fylkesnummer,
        synligISøk,
      });
      await onOppdatert();
    } catch {
      setFeil('Kunne ikke lagre innstillingen. Prøv igjen.');
    } finally {
      setLagrer(false);
    }
  };

  return (
    <>
      <HStack gap='space-6' align='center'>
        <HelpText
          id={hjelpetekstId}
          title='Info om synlighet i søk'
          placement={'bottom'}
        >
          <SynligISøkInfo />
        </HelpText>
        <Switch
          checked={rekrutteringstreff.synligISøk}
          loading={lagrer}
          position='right'
          aria-describedby={hjelpetekstId}
          onChange={(e) => endre(e.target.checked)}
        >
          Vis i søk
        </Switch>
      </HStack>
      {feil && (
        <Alert variant='error' size='small'>
          {feil}
        </Alert>
      )}
    </>
  );
};

export default RekrutteringstreffSynligISøkSwitch;
