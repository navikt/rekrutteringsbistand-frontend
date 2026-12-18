'use client';

import { oppdaterRekrutteringstreff } from '@/app/api/rekrutteringstreff/[...slug]/mutations';
import { RekrutteringstreffUtenHendelserDTO } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import SynligISøkInfo from '@/app/rekrutteringstreff/_ui/SynligISøkInfo';
import { Alert, HelpText, HStack, Switch, Tooltip } from '@navikt/ds-react';
import { FC, useState } from 'react';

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

  const tooltipTekst = rekrutteringstreff.synligISøk
    ? 'Klikk for å skjule WorkOp fra søk'
    : 'Klikk for å vise WorkOp i søk';

  return (
    <>
      <HStack gap='space-6' align='center'>
        <HelpText title='Info om synlighet i søk' placement={'bottom'}>
          <SynligISøkInfo />
        </HelpText>
        <Tooltip content={tooltipTekst} offset={2}>
          <Switch
            checked={rekrutteringstreff.synligISøk}
            loading={lagrer}
            position='right'
            onChange={(e) => endre(e.target.checked)}
          >
            Vis i søk
          </Switch>
        </Tooltip>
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
