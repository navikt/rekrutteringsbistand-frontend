'use client';
import type { JobbsøkerDTO } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkere';
import { fordelIntervjuer } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/mutations';
import Feilvarsel from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/Feilvarsel';
import StegHeader from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/StegHeader';
import {
  lagDeltakernummeroppslag,
  lagNavnvisning,
  sammenlignDeltakernummer,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';
import type {
  StegBasisProps,
  StegLagringProps,
  StegNavigasjonProps,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/treffgjennomføringStegProps';
import { useGåVidere } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/useGåVidere';
import { useRapporterLagringsstatus } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/useRapporterLagringsstatus';
import Interessematrise from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/interesse/Interessematrise';
import { lagInteresseoversikt } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/interesse/interesseoversikt';
import { useInteresseAutolagring } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/interesse/useInteresseAutolagring';
import Stegnavigasjon from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/navigasjon/Stegnavigasjon';
import { Checkbox, LocalAlert, Tooltip, VStack } from '@navikt/ds-react';
import { FC, useMemo } from 'react';

type Props = StegBasisProps &
  StegLagringProps &
  StegNavigasjonProps & {
    erWorkOp: boolean;
    jobbsøkere: JobbsøkerDTO[];
  };

const LÅST_FORKLARING =
  'Låst fordi jobbsøkeren har en registrert vurdering hos arbeidsgiveren. Nullstill vurderingen i «Vurdering og oppfølging» før du fjerner interessen.';

const Interesse: FC<Props> = ({
  rekrutteringstreffId,
  erWorkOp,
  treffgjennomføring,
  arbeidsgivere,
  jobbsøkere,
  oppdatering,
  onLagringsstatusEndret,
  onTilbake,
  onNeste,
  nesteErLåstOpp,
}) => {
  const {
    treffgjennomføringForVisning,
    erInteresseVentende,
    harLagringsfeil,
    harVentendeLagring,
    statusmelding,
    lagreInteresse,
  } = useInteresseAutolagring({
    rekrutteringstreffId,
    treffgjennomføring,
    oppdatering,
  });
  const { gårVidere, feil: fordelingsfeil, gåVidere } = useGåVidere(onNeste);
  const visNavn = lagNavnvisning(treffgjennomføring);
  const lagrer = harVentendeLagring || gårVidere;
  useRapporterLagringsstatus(lagrer, onLagringsstatusEndret);
  const { harInteresse, harVurdering, antallInteresser } = useMemo(
    () => lagInteresseoversikt(treffgjennomføringForVisning),
    [treffgjennomføringForVisning],
  );
  const fremmøtte = useMemo(() => {
    const møtt = new Set(treffgjennomføring.oppmøte);
    const nummerPerPerson = lagDeltakernummeroppslag(treffgjennomføring);
    return jobbsøkere
      .filter((jobbsøker) => møtt.has(jobbsøker.personTreffId))
      .sort((a, b) =>
        sammenlignDeltakernummer(
          nummerPerPerson.get(a.personTreffId),
          nummerPerPerson.get(b.personTreffId),
        ),
      );
  }, [jobbsøkere, treffgjennomføring]);

  // På WorkOp fordeles intervjuene automatisk første gang brukeren går videre.
  const fordelFørsteGang = async () => {
    if (
      !erWorkOp ||
      treffgjennomføringForVisning.interesser.length === 0 ||
      treffgjennomføringForVisning.intervjufordelinger.length > 0
    ) {
      return;
    }

    await oppdatering.brukLagretSvar(
      await fordelIntervjuer(rekrutteringstreffId),
    );
  };

  const gåTilIntervjufordeling = () =>
    gåVidere(
      fordelFørsteGang,
      'Kunne ikke fordele intervjuene. Prøv å gå videre på nytt.',
    );

  return (
    <VStack gap='space-24'>
      <Stegnavigasjon
        tilbake={{ onClick: onTilbake, deaktivert: lagrer }}
        neste={{
          onClick: () => void gåTilIntervjufordeling(),
          deaktivert:
            lagrer ||
            (!nesteErLåstOpp &&
              treffgjennomføringForVisning.interesser.length === 0),
          laster: gårVidere,
        }}
      />

      <section
        aria-labelledby='treffgjennomføring-interesse-heading'
        aria-busy={harVentendeLagring}
      >
        <VStack gap='space-16'>
          <StegHeader
            tilstandErUbekreftet={oppdatering.tilstandErUbekreftet}
            id='treffgjennomføring-interesse-heading'
            tittel='Interesse'
            beskrivelse='Registrer hvilke arbeidsgivere de fremmøtte jobbsøkerne er interessert i å møte. '
            lagrer={lagrer}
            feil={harLagringsfeil}
            statusmelding={statusmelding}
          />

          {fremmøtte.length === 0 ? (
            <LocalAlert as='div' status='announcement'>
              <LocalAlert.Content>
                Ingen jobbsøkere er registrert som møtt.
              </LocalAlert.Content>
            </LocalAlert>
          ) : (
            <Interessematrise
              caption='Hvilke arbeidsgivere jobbsøkerne er interessert i å møte'
              idPrefiks='treffgjennomføring-interesse'
              arbeidsgivere={arbeidsgivere}
              jobbsøkere={fremmøtte}
              visNavn={visNavn}
              antallForJobbsøker={antallInteresser}
              renderCelle={({
                personTreffId,
                arbeidsgiverTreffId,
                ariaLabelledBy,
              }) => {
                const lagrerDenneInteressen = erInteresseVentende(
                  personTreffId,
                  arbeidsgiverTreffId,
                );
                const låstAvVurdering = harVurdering(
                  personTreffId,
                  arbeidsgiverTreffId,
                );
                const avkrysning = (
                  <Checkbox
                    hideLabel
                    checked={harInteresse(personTreffId, arbeidsgiverTreffId)}
                    disabled={gårVidere || låstAvVurdering}
                    aria-labelledby={ariaLabelledBy}
                    onChange={(event) =>
                      lagreInteresse(
                        personTreffId,
                        arbeidsgiverTreffId,
                        event.target.checked,
                      )
                    }
                  >
                    {låstAvVurdering
                      ? LÅST_FORKLARING
                      : lagrerDenneInteressen
                        ? 'Lagrer interesse'
                        : 'Interessert i å møte'}
                  </Checkbox>
                );
                if (!låstAvVurdering) return avkrysning;
                return (
                  <Tooltip content={LÅST_FORKLARING}>
                    <span tabIndex={0} className='inline-flex'>
                      {avkrysning}
                    </span>
                  </Tooltip>
                );
              }}
            />
          )}
        </VStack>
      </section>

      {harLagringsfeil && (
        <Feilvarsel>
          Én eller flere interesser kunne ikke lagres og ble tilbakestilt. Prøv
          igjen.
        </Feilvarsel>
      )}

      {fordelingsfeil && <Feilvarsel>{fordelingsfeil}</Feilvarsel>}
    </VStack>
  );
};

export default Interesse;
