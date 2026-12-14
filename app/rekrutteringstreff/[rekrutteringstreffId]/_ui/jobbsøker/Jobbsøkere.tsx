'use client';

import { InviterInternalDto, InviterDialog } from './InviterDialog';
import JobbsøkerHandlingsrad from './JobbsøkerHandlingsrad';
import JobbsøkerListe from './JobbsøkerListe';
import JobbsøkerMassehandlingDialog from './JobbsøkerMassehandlingDialog';
import {
  useJobbsøkerValg,
  useJobbsøkerValgStore,
} from './JobbsøkerValgContext';
import { kanBrukeMassehandlinger } from './erValgbarJobbsøker';
import JobbsøkerFilterrad from './filter/JobbsøkerFilterrad';
import { useJobbsøkerSøkContext } from './filter/JobbsøkerSøkContext';
import {
  Massehandling,
  MassehandlingJobbsøker,
  kanUtføreMassehandling,
  oppdaterMasseutvalg,
} from './massehandlinger';
import {
  JobbsøkerSøkResponsDTO,
  useJobbsøkerSøk,
} from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useJobbsøkerSøk';
import { useOppdaterJobbsøkere } from '@/app/api/rekrutteringstreff/[...slug]/jobbsøkere/useOppdaterJobbsøkere';
import { treffgjennomføringEndepunkt } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringEndepunkter';
import { useRekrutteringstreff } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import IngenJobbsøkereMelding from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/jobbsøker/IngenJobbsøkereMelding';
import ForFåJobbsøkereVarselBanner from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/omTreffet/ForFåJobbsøkereVarselBanner';
import { useRekrutteringstreffContext } from '@/app/rekrutteringstreff/_providers/RekrutteringstreffContext';
import {
  RekrutteringstreffKategori,
  RekrutteringstreffStatus,
} from '@/app/rekrutteringstreff/_types/constants';
import { datostrengTilDato } from '@/app/rekrutteringstreff/_utils/DatoTidFormaterere';
import { skalViseVarselSjekk } from '@/app/rekrutteringstreff/_utils/FærreEnnTreJaVarselSjekk';
import SWRLaster from '@/components/SWRLaster';
import { RekbisError } from '@/util/rekbisError';
import { Alert, Link } from '@navikt/ds-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useSWRConfig } from 'swr';

const JOBBSØKER_POLLING_INTERVALL_MS = 3000;

const JobbsøkereInnhold = () => {
  const { rekrutteringstreffId } = useRekrutteringstreffContext();
  const { data: treff, mutate: oppdaterTreff } = useRekrutteringstreff(
    rekrutteringstreffId,
    JOBBSØKER_POLLING_INTERVALL_MS,
  );
  const søkState = useJobbsøkerSøkContext();
  const { valgteJobbsøkere, fjernEn, fjernAlleValg, synkroniserValgte } =
    useJobbsøkerValg();

  const jobbsøkerHook = useJobbsøkerSøk(
    rekrutteringstreffId,
    {
      side: søkState.side,
      antallPerSide: søkState.antallPerSide,
      sorteringsfelt: søkState.sorteringsfelt,
      sorteringsretning: søkState.sorteringsretning,
      fritekst: søkState.fritekst || undefined,
      status: søkState.status.length > 0 ? søkState.status : undefined,
      aktuellForTreffStatus:
        søkState.aktuellForTreffStatus.length > 0
          ? søkState.aktuellForTreffStatus
          : undefined,
      aldersgruppe:
        søkState.aldersgruppe.length > 0 ? søkState.aldersgruppe : undefined,
      kontornummer:
        søkState.kontornummer.length > 0 ? søkState.kontornummer : undefined,
    },
    JOBBSØKER_POLLING_INTERVALL_MS,
  );
  const oppdaterJobbsøkerCache = useOppdaterJobbsøkere();
  const { mutate } = useSWRConfig();
  const oppdaterJobbsøkere = useCallback(async () => {
    await Promise.all([
      oppdaterJobbsøkerCache(rekrutteringstreffId),
      // Henter gjennomføringen på nytt bare der den allerede er i bruk.
      mutate(treffgjennomføringEndepunkt(rekrutteringstreffId)),
      oppdaterTreff(),
    ]);
  }, [oppdaterJobbsøkerCache, mutate, rekrutteringstreffId, oppdaterTreff]);

  const jobbsøkerePåSiden = jobbsøkerHook.data?.jobbsøkere;
  useEffect(() => {
    if (jobbsøkerePåSiden) {
      synkroniserValgte(jobbsøkerePåSiden);
    }
  }, [jobbsøkerePåSiden, synkroniserValgte]);

  const [inviterÅpen, setInviterÅpen] = useState(false);
  const [inviterModalJobbsøkere, setInviterModalJobbsøkere] = useState<
    InviterInternalDto[]
  >([]);
  const [handling, setHandling] = useState<'status' | 'slett' | null>(null);
  const [masseutvalg, setMasseutvalg] = useState<MassehandlingJobbsøker[]>([]);
  const [forbereder, setForbereder] = useState<Massehandling | null>(null);
  const [handlingsfeil, setHandlingsfeil] = useState<string | null>(null);
  const forberederRef = useRef<number | null>(null);
  const forberedelseGenerasjon = useRef(0);
  const usikreInvitasjoner = useRef(new Map<string, MassehandlingJobbsøker>());

  const filterNøkkel = `${rekrutteringstreffId}|${søkState.fritekst}|${søkState.status.join(',')}|${søkState.aktuellForTreffStatus.join(',')}|${søkState.kontornummer.join(',')}|${søkState.aldersgruppe.join(',')}`;
  useLayoutEffect(() => {
    const avsluttForberedelse = () => {
      forberedelseGenerasjon.current++;
      forberederRef.current = null;
    };
    const ugyldiggjør = () => {
      avsluttForberedelse();
      setForbereder(null);
    };
    ugyldiggjør();
    fjernAlleValg();
    // Abonnementet fanger også avmarkering og ny markering mellom renderinger.
    const avsluttAbonnement = useJobbsøkerValgStore.subscribe((ny, forrige) => {
      const forrigeIder = new Set(
        forrige.valgteJobbsøkere.map((j) => j.personTreffId),
      );
      if (
        ny.valgteJobbsøkere.length !== forrigeIder.size ||
        ny.valgteJobbsøkere.some((j) => !forrigeIder.has(j.personTreffId))
      ) {
        ugyldiggjør();
      }
    });
    return () => {
      avsluttAbonnement();
      avsluttForberedelse();
    };
  }, [filterNøkkel, fjernAlleValg]);

  useEffect(() => {
    const responsSide = jobbsøkerHook.data?.side;
    if (responsSide !== undefined && responsSide !== søkState.side) {
      søkState.setSide(responsSide);
    }
  }, [jobbsøkerHook.data?.side, søkState]);

  const kontrollerTreff = async (handling: Massehandling) => {
    const oppdatert = await oppdaterTreff();
    return handling === 'inviter'
      ? oppdatert?.status === RekrutteringstreffStatus.PUBLISERT
      : kanBrukeMassehandlinger(oppdatert?.status);
  };

  const åpneHandling = async (nesteHandling: Massehandling) => {
    if (
      forberederRef.current !== null ||
      valgteJobbsøkere.length === 0 ||
      !kanBrukeMassehandlinger(treff?.status)
    )
      return;
    if (
      nesteHandling === 'inviter' &&
      treff?.status !== RekrutteringstreffStatus.PUBLISERT
    )
      return;
    const generasjon = ++forberedelseGenerasjon.current;
    forberederRef.current = generasjon;
    const erAktuell = () => forberedelseGenerasjon.current === generasjon;
    setForbereder(nesteHandling);
    setHandlingsfeil(null);
    try {
      const oppdaterte = await oppdaterMasseutvalg(
        rekrutteringstreffId,
        valgteJobbsøkere,
      );
      if (!erAktuell()) return;
      const kanUtføre = await kontrollerTreff(nesteHandling);
      if (!erAktuell()) return;
      if (!kanUtføre) {
        setHandlingsfeil(
          'Treffets status er endret. Handlingen kan ikke utføres.',
        );
        return;
      }
      setMasseutvalg(oppdaterte);
      synkroniserValgte(oppdaterte.filter((j) => j.tilgjengelig));
      if (nesteHandling === 'inviter') {
        setInviterModalJobbsøkere(
          oppdaterte.filter((j) => kanUtføreMassehandling('inviter', j)),
        );
        setInviterÅpen(true);
      } else {
        setHandling(nesteHandling);
      }
    } catch (error) {
      RekbisError.ensure(error);
      if (!erAktuell()) return;
      setHandlingsfeil(
        'Kunne ikke kontrollere de markerte jobbsøkerne. Prøv igjen.',
      );
    } finally {
      if (erAktuell()) {
        forberederRef.current = null;
        setForbereder(null);
      }
    }
  };

  const lukkInviterModal = () => {
    usikreInvitasjoner.current.clear();
    setInviterÅpen(false);
    setInviterModalJobbsøkere([]);
  };

  const håndterFullførte = async (ider: string[], oppdaterCache = true) => {
    ider.forEach(fjernEn);
    if (oppdaterCache) await oppdaterJobbsøkere();
  };

  const håndterInvitasjonSendt = () => {
    const innsendteIder = inviterModalJobbsøkere.map((j) => j.personTreffId);
    lukkInviterModal();
    void håndterFullførte(innsendteIder).catch((error) => {
      RekbisError.ensure(error);
      setHandlingsfeil(
        'Invitasjonene er sendt, men listen kunne ikke oppdateres. Last siden på nytt.',
      );
    });
  };

  const svarfristSomDato = datostrengTilDato(treff?.svarfrist);
  const skalViseVarsel =
    !!treff &&
    skalViseVarselSjekk(
      treff.status,
      treff.antallJobbsøkereSvartJa,
      treff.antallJobbsøkereFåttJobb,
      svarfristSomDato,
    );

  return (
    <div className='flex flex-col gap-4'>
      {treff?.kategori === RekrutteringstreffKategori.WORKOP && (
        <Alert variant='info' size='small'>
          Det skal planlegges for 25 jobbsøkere i et WorkOp møte.
        </Alert>
      )}
      {skalViseVarsel && treff && (
        <ForFåJobbsøkereVarselBanner
          antallJobbsøkereSvartJa={treff.antallJobbsøkereSvartJa}
          antallJobbsøkereFåttJobb={treff.antallJobbsøkereFåttJobb}
        />
      )}
      <JobbsøkerFilterrad
        antallPerStatus={jobbsøkerHook.data?.antallPerStatus}
        antallPerAktuellForTreffStatus={
          jobbsøkerHook.data?.antallPerAktuellForTreffStatus
        }
        antallPerAldersgruppe={jobbsøkerHook.data?.antallPerAldersgruppe}
        antallPerKontor={jobbsøkerHook.data?.antallPerKontor}
      />
      {handlingsfeil && <p role='alert'>{handlingsfeil}</p>}
      <SWRLaster<[JobbsøkerSøkResponsDTO | null]> hooks={[jobbsøkerHook]}>
        {(data) => {
          if (!data) return null;
          const { jobbsøkere, totalt, antallSkjulte, antallSlettede, side } =
            data;

          return (
            <>
              <JobbsøkerHandlingsrad
                jobbsøkere={jobbsøkere}
                side={side}
                totalt={totalt}
                antallSkjulte={antallSkjulte}
                antallSlettede={antallSlettede}
                treffStatus={treff?.status}
                onÅpneHandling={(h) => void åpneHandling(h)}
                forbereder={forbereder}
              />

              {jobbsøkere.length > 0 && treff?.status ? (
                <JobbsøkerListe
                  jobbsøkere={jobbsøkere}
                  rekrutteringstreffId={rekrutteringstreffId}
                  treffStatus={treff.status}
                  oppdaterJobbsøkere={oppdaterJobbsøkere}
                />
              ) : søkState.harAktiveFiltre ? (
                <Alert variant='info' className='m-4'>
                  Ingen jobbsøkere matcher det aktive filteret.{' '}
                  <Link as='button' onClick={søkState.tømAlleFiltre}>
                    Tøm alle filtre
                  </Link>
                </Alert>
              ) : (
                <IngenJobbsøkereMelding />
              )}
            </>
          );
        }}
      </SWRLaster>

      {inviterÅpen && (
        <InviterDialog
          open={inviterÅpen}
          onClose={lukkInviterModal}
          inviterInternalDtoer={inviterModalJobbsøkere}
          onInvitasjonSendt={håndterInvitasjonSendt}
          onUsikkertUtfall={(ider) => {
            for (const j of masseutvalg) {
              if (ider.includes(j.personTreffId)) {
                usikreInvitasjoner.current.set(j.personTreffId, j);
              }
            }
          }}
          kanInvitere={treff?.status === RekrutteringstreffStatus.PUBLISERT}
          utelatteJobbsøkere={masseutvalg.filter(
            (j) => !kanUtføreMassehandling('inviter', j),
          )}
          kontrollerUtvalg={async () => {
            const lokaleIder = new Set(
              inviterModalJobbsøkere.map((j) => j.personTreffId),
            );
            const kontrollutvalg = new Map(usikreInvitasjoner.current);
            for (const j of masseutvalg) {
              if (lokaleIder.has(j.personTreffId)) {
                kontrollutvalg.set(j.personTreffId, j);
              }
            }
            const kontrollerte = await oppdaterMasseutvalg(
              rekrutteringstreffId,
              [...kontrollutvalg.values()],
            );
            for (const j of kontrollerte) {
              if (
                usikreInvitasjoner.current.has(j.personTreffId) &&
                j.tilgjengelig &&
                j.status === 'INVITERT'
              ) {
                fjernEn(j.personTreffId);
                usikreInvitasjoner.current.delete(j.personTreffId);
              }
            }
            const oppdaterte = kontrollerte.filter((j) =>
              lokaleIder.has(j.personTreffId),
            );
            synkroniserValgte(oppdaterte.filter((j) => j.tilgjengelig));
            const tillatte = oppdaterte.filter((j) =>
              kanUtføreMassehandling('inviter', j),
            );
            setInviterModalJobbsøkere(tillatte);
            setMasseutvalg((forrige) =>
              forrige.map(
                (j) =>
                  oppdaterte.find(
                    (ny) => ny.personTreffId === j.personTreffId,
                  ) ?? j,
              ),
            );
            return (
              (await kontrollerTreff('inviter')) &&
              tillatte.length === inviterModalJobbsøkere.length
            );
          }}
          onFjernJobbsøker={(personTreffId) => {
            setMasseutvalg((prev) =>
              prev.filter((j) => j.personTreffId !== personTreffId),
            );
            setInviterModalJobbsøkere((prev) =>
              prev.filter((j) => j.personTreffId !== personTreffId),
            );
          }}
        />
      )}
      {handling && (
        <JobbsøkerMassehandlingDialog
          handling={handling}
          treffId={rekrutteringstreffId}
          jobbsøkere={masseutvalg}
          kanUtføre={kanBrukeMassehandlinger(treff?.status)}
          kontrollerTreff={() => kontrollerTreff(handling)}
          onClose={() => setHandling(null)}
          onFerdig={håndterFullførte}
        />
      )}
    </div>
  );
};

const Jobbsøkere = () => <JobbsøkereInnhold />;

export default Jobbsøkere;
