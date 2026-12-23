import { RekrutteringstreffAPI } from '@/app/api/api-routes';
import { mockHentArbeidsgivereForTreff } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/arbeidsgivereMockBackend';
import {
  harRegistreringer,
  tellRegistreringer,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
import { RomnavnSchema } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/romnavn';
import {
  fordelIntervjuerForenklet,
  fordelJobbsøkerePåRom,
  frigiDeltakernummer,
  lagRegistreringshint,
  oppdaterRomEtterOppmøte,
  sorterEtterDeltakernummer,
  startRomfordeling,
  tildelDeltakernummer,
  toggleOppmøte,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockDomene.msw';
import {
  erWorkOp,
  hentEllerOpprettTreffgjennomføring,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringMockTilstand.msw';
import {
  ArbeidsgiverIntervjufordelingSchema,
  FlyttJobbsøkerRomSchema,
  GjeldendeStegSchema,
  MøteoppsettSchema,
  VurderingSchema,
  type ArbeidsgiverIntervjufordelingDTO,
  type GjeldendeSteg,
  type InteresseDTO,
  type TreffgjennomføringDTO,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/treffgjennomføringSchema';
import { harVurderingsinnhold } from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/vurdering';
import { byggMswScopeKey } from '@/app/api/rekrutteringstreff/mswScope';
import { treffgjennomføringStore } from '@/app/api/rekrutteringstreff/mswState';
import {
  lagDeltakernummeroppslag,
  sammenlignDeltakernummer,
} from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/treffgjennomføring/felles/deltakernavn';
import { getMock, postMock, putMock } from '@/mocks/mockUtils';
import { HttpResponse } from 'msw';

//TODO: Vurder om denne bør forenkles etter produksjonssetting, om vi kan bruke mer statiske data i mock da, som er enklere å vedlikeholde.

const TREFFGJENNOMFØRING_OG_OPPFOLGING_STI = `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/treffgjennomforing-og-oppfolging`;
const TREFFGJENNOMFØRING_STI = `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/treffgjennomforing`;
const OPPFOLGING_STI = `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/oppfolging`;

const feilrespons = (
  feil: string,
  status: number,
  ekstra: Record<string, unknown> = {},
) => HttpResponse.json({ feil, ...ekstra }, { status });

const treffIdFra = (
  params: Record<string, string | readonly string[] | undefined>,
) => params.rekrutteringstreffId as string;

const validerWorkOp = (rekrutteringstreffId: string) =>
  erWorkOp(rekrutteringstreffId)
    ? null
    : feilrespons('Endepunktet er bare tilgjengelig for WorkOp-treff.', 400);

const STEG_REKKEFØLGE = GjeldendeStegSchema.options;

const erMinst = (steg: GjeldendeSteg, grense: GjeldendeSteg) =>
  STEG_REKKEFØLGE.indexOf(steg) >= STEG_REKKEFØLGE.indexOf(grense);

const senesteSteg = (
  nåværende: GjeldendeSteg,
  minst: GjeldendeSteg,
): GjeldendeSteg => (erMinst(nåværende, minst) ? nåværende : minst);

// Som `MøteplanService.krevMøteoppsett`: rom kan bare endres etter at
// møteoppsettet er lagret. Lagringen flytter steget fram til ROM.
const kravOmLagretMøteoppsett = (treffgjennomføring: TreffgjennomføringDTO) =>
  erMinst(treffgjennomføring.gjeldendeSteg, 'ROM')
    ? null
    : feilrespons(
        'Møteoppsettet må opprettes før romfordeling kan endres',
        400,
      );

const arbeidsgiverIderForTreff = (
  request: Request,
  treffId: string,
): string[] =>
  mockHentArbeidsgivereForTreff(request, treffId)
    .map((arbeidsgiver) => arbeidsgiver.arbeidsgiverTreffId)
    .filter((id): id is string => Boolean(id));

type Intervjupar = Pick<InteresseDTO, 'personTreffId' | 'arbeidsgiverTreffId'>;

const erSammePar = (venstre: Intervjupar, høyre: Intervjupar) =>
  venstre.personTreffId === høyre.personTreffId &&
  venstre.arbeidsgiverTreffId === høyre.arbeidsgiverTreffId;

const oppdaterPar = <T extends Intervjupar>(
  par: T[],
  nyttPar: T,
  valgt: boolean,
): T[] => {
  if (valgt) {
    return par.some((eksisterendePar) => erSammePar(eksisterendePar, nyttPar))
      ? par
      : [...par, nyttPar];
  }

  return par.filter((eksisterendePar) => !erSammePar(eksisterendePar, nyttPar));
};

const fjernPersonFraIntervjufordelinger = (
  intervjufordelinger: ArbeidsgiverIntervjufordelingDTO[],
  personTreffId: string,
  arbeidsgiverTreffId?: string,
): ArbeidsgiverIntervjufordelingDTO[] =>
  intervjufordelinger.map((fordeling) =>
    arbeidsgiverTreffId && fordeling.arbeidsgiverTreffId !== arbeidsgiverTreffId
      ? fordeling
      : {
          ...fordeling,
          inkludertePersonTreffIder: fordeling.inkludertePersonTreffIder.filter(
            (id) => id !== personTreffId,
          ),
          ekskludertePersonTreffIder:
            fordeling.ekskludertePersonTreffIder.filter(
              (id) => id !== personTreffId,
            ),
        },
  );

const leggTilPersonSistInkludert = (
  intervjufordelinger: ArbeidsgiverIntervjufordelingDTO[],
  personTreffId: string,
  arbeidsgiverTreffId: string,
): ArbeidsgiverIntervjufordelingDTO[] => {
  const finnes = intervjufordelinger.some(
    (fordeling) => fordeling.arbeidsgiverTreffId === arbeidsgiverTreffId,
  );
  if (!finnes) {
    return [
      ...intervjufordelinger,
      {
        arbeidsgiverTreffId,
        inkludertePersonTreffIder: [personTreffId],
        ekskludertePersonTreffIder: [],
      },
    ];
  }
  return intervjufordelinger.map((fordeling) =>
    fordeling.arbeidsgiverTreffId !== arbeidsgiverTreffId ||
    fordeling.inkludertePersonTreffIder.includes(personTreffId) ||
    fordeling.ekskludertePersonTreffIder.includes(personTreffId)
      ? fordeling
      : {
          ...fordeling,
          inkludertePersonTreffIder: [
            ...fordeling.inkludertePersonTreffIder,
            personTreffId,
          ],
        },
  );
};

const validerPar = (
  request: Request,
  treffId: string,
  treffgjennomføring: TreffgjennomføringDTO,
  par: Intervjupar,
) => {
  if (!par.personTreffId || !par.arbeidsgiverTreffId) {
    return feilrespons('Ugyldig intervjupar.', 400);
  }
  if (!treffgjennomføring.oppmøte.includes(par.personTreffId)) {
    return feilrespons('Jobbsøkeren er ikke registrert som møtt.', 409);
  }
  if (
    !arbeidsgiverIderForTreff(request, treffId).includes(
      par.arbeidsgiverTreffId,
    )
  ) {
    return feilrespons('Arbeidsgiveren deltar ikke på treffet.', 409);
  }

  return null;
};

export const hentTreffgjennomføring = (
  request: Request,
  treffId: string,
): TreffgjennomføringDTO =>
  hentEllerOpprettTreffgjennomføring(
    byggMswScopeKey(request, treffId),
    treffId,
    arbeidsgiverIderForTreff(request, treffId),
  );

const lagre = (
  request: Request,
  treffId: string,
  treffgjennomføring: TreffgjennomføringDTO,
): TreffgjennomføringDTO => {
  treffgjennomføringStore.set(
    byggMswScopeKey(request, treffId),
    treffgjennomføring,
  );
  return treffgjennomføring;
};

export const treffgjennomføringMSWHandler = getMock(
  TREFFGJENNOMFØRING_OG_OPPFOLGING_STI,
  ({ params, request }) => {
    const treffId = treffIdFra(params);
    return HttpResponse.json(hentTreffgjennomføring(request, treffId));
  },
);

export const oppmøteMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/oppmote`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const body = (await request.json()) as {
      personTreffId?: string;
      møtt?: boolean;
    };
    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    const personTreffId = body.personTreffId;
    if (!personTreffId) return HttpResponse.json(treffgjennomføring);

    const oppmøteUsortert =
      typeof body.møtt === 'boolean'
        ? body.møtt
          ? Array.from(new Set([...treffgjennomføring.oppmøte, personTreffId]))
          : treffgjennomføring.oppmøte.filter((id) => id !== personTreffId)
        : toggleOppmøte(treffgjennomføring.oppmøte, personTreffId);

    const registreringer = tellRegistreringer(
      treffgjennomføring,
      personTreffId,
    );
    if (
      !oppmøteUsortert.includes(personTreffId) &&
      harRegistreringer(registreringer)
    ) {
      return feilrespons(
        'Jobbsøkeren har registreringer og oppmøtet kan derfor ikke fjernes.',
        409,
        { hint: lagRegistreringshint(registreringer) },
      );
    }

    const deltakernummer = !oppmøteUsortert.includes(personTreffId)
      ? frigiDeltakernummer(treffgjennomføring.deltakernummer, personTreffId)
      : erWorkOp(treffId)
        ? tildelDeltakernummer(treffgjennomføring.deltakernummer, personTreffId)
        : treffgjennomføring.deltakernummer;
    // Backend leser oppmøte og romlister sortert etter deltakernummer.
    const oppmøte = sorterEtterDeltakernummer(oppmøteUsortert, deltakernummer);
    const arbeidsgiverIder = arbeidsgiverIderForTreff(request, treffId);
    const skalStarteRomfordeling =
      erWorkOp(treffId) &&
      treffgjennomføring.rom.length === 0 &&
      oppmøte.includes(personTreffId) &&
      arbeidsgiverIder.length > 0;
    const romfordeling = skalStarteRomfordeling
      ? startRomfordeling(
          oppmøte,
          treffgjennomføring.antallRom,
          arbeidsgiverIder,
        )
      : {
          rom: oppdaterRomEtterOppmøte(treffgjennomføring.rom, oppmøte),
          arbeidsgiverRekkefølge: treffgjennomføring.arbeidsgiverRekkefølge,
        };
    const rom = romfordeling.rom.map((rommet) => ({
      ...rommet,
      jobbsøkere: sorterEtterDeltakernummer(rommet.jobbsøkere, deltakernummer),
    }));

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        oppmøte,
        deltakernummer,
        rom,
        arbeidsgiverRekkefølge: romfordeling.arbeidsgiverRekkefølge,
      }),
    );
  },
);

export const møteoppsettMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/moteoppsett`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const workOpFeil = validerWorkOp(treffId);
    if (workOpFeil) return workOpFeil;

    const resultat = MøteoppsettSchema.safeParse(await request.json());
    const treffgjennomføring = hentTreffgjennomføring(request, treffId);

    if (!resultat.success) {
      return feilrespons('Ugyldig møteoppsett.', 400);
    }

    // Møteoppsettet er lagret før når steget er flyttet fram til ROM. Da endres bare tidene.
    if (erMinst(treffgjennomføring.gjeldendeSteg, 'ROM')) {
      return HttpResponse.json(
        lagre(request, treffId, {
          ...treffgjennomføring,
          starttidspunkt: resultat.data.starttidspunkt,
          varighetPerMøteMinutter: resultat.data.varighetPerMøteMinutter,
        }),
      );
    }

    // Som `MøteplanService.opprettMøteplan`: første lagring krever fremmøtte og
    // arbeidsgivere. Ellers lagres ingenting.
    if (treffgjennomføring.oppmøte.length === 0) {
      return feilrespons('Minst én jobbsøker må være registrert møtt', 400);
    }
    const arbeidsgiverIder = arbeidsgiverIderForTreff(request, treffId);
    if (arbeidsgiverIder.length === 0) {
      return feilrespons('Treffet må ha minst én arbeidsgiver', 400);
    }

    // Første lagring beholder fordelingen som ble startet ved oppmøte.
    const romfordeling =
      treffgjennomføring.rom.length > 0
        ? {
            rom: treffgjennomføring.rom,
            arbeidsgiverRekkefølge: treffgjennomføring.arbeidsgiverRekkefølge,
          }
        : startRomfordeling(
            treffgjennomføring.oppmøte,
            treffgjennomføring.antallRom,
            arbeidsgiverIder,
          );

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        ...resultat.data,
        ...romfordeling,
        gjeldendeSteg: senesteSteg(treffgjennomføring.gjeldendeSteg, 'ROM'),
      }),
    );
  },
);

export const romfordelingMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/romfordeling/:personTreffId`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const personTreffId = params.personTreffId as string;
    const workOpFeil = validerWorkOp(treffId);
    if (workOpFeil) return workOpFeil;

    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    const møteoppsettFeil = kravOmLagretMøteoppsett(treffgjennomføring);
    if (møteoppsettFeil) return møteoppsettFeil;
    const resultat = FlyttJobbsøkerRomSchema.safeParse(await request.json());

    if (!resultat.success) {
      return feilrespons('Ugyldig romflytting.', 400);
    }

    if (!treffgjennomføring.oppmøte.includes(personTreffId)) {
      return feilrespons('Bare fremmøtte jobbsøkere kan plasseres i rom.', 400);
    }

    const { romnummer: målromnummer } = resultat.data;
    if (
      !Number.isInteger(målromnummer) ||
      målromnummer < 1 ||
      målromnummer > treffgjennomføring.antallRom
    ) {
      return feilrespons(`Ugyldig romnummer: ${målromnummer}.`, 400);
    }

    if (!treffgjennomføring.rom.some((rom) => rom.romnummer === målromnummer)) {
      return feilrespons(
        'Romfordelingen må opprettes før jobbsøkere kan flyttes.',
        400,
      );
    }
    const deltakernummerKart = lagDeltakernummeroppslag(treffgjennomføring);

    const nyeRom = treffgjennomføring.rom.map((rom) => {
      const utenPerson = rom.jobbsøkere.filter((id) => id !== personTreffId);
      const liste =
        rom.romnummer === målromnummer
          ? [...utenPerson, personTreffId]
          : utenPerson;

      liste.sort((a, b) =>
        sammenlignDeltakernummer(
          deltakernummerKart.get(a),
          deltakernummerKart.get(b),
        ),
      );
      return {
        ...rom,
        jobbsøkere: liste,
      };
    });

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        rom: nyeRom,
      }),
    );
  },
);

export const fordelRomMSWHandler = postMock(
  `${TREFFGJENNOMFØRING_STI}/romfordeling/fordel`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const workOpFeil = validerWorkOp(treffId);
    if (workOpFeil) return workOpFeil;

    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    const møteoppsettFeil = kravOmLagretMøteoppsett(treffgjennomføring);
    if (møteoppsettFeil) return møteoppsettFeil;
    const rom = fordelJobbsøkerePåRom(
      treffgjennomføring.oppmøte,
      treffgjennomføring.antallRom,
    ).map((rom) => ({
      ...rom,
      navn:
        treffgjennomføring.rom.find(
          ({ romnummer }) => romnummer === rom.romnummer,
        )?.navn ?? null,
    }));

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        rom,
      }),
    );
  },
);

export const romnavnMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/romnavn`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const workOpFeil = validerWorkOp(treffId);
    if (workOpFeil) return workOpFeil;

    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    // Rommene finnes fra første oppmøte. Møteoppsettet trenger ikke være lagret.
    if (treffgjennomføring.rom.length === 0) {
      return feilrespons('Treffet har ingen rom ennå', 400);
    }
    const resultat = RomnavnSchema.safeParse(await request.json());
    if (!resultat.success) return feilrespons('Ugyldige romnavn.', 400);

    const navnPåRom = new Map(
      resultat.data.romnavn.map(({ romnummer, navn }) => [romnummer, navn]),
    );
    if (
      resultat.data.romnavn.length !== treffgjennomføring.antallRom ||
      treffgjennomføring.rom.some(({ romnummer }) => !navnPåRom.has(romnummer))
    ) {
      return feilrespons('Alle rom må være med nøyaktig én gang.', 400);
    }

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        rom: treffgjennomføring.rom.map((rom) => ({
          ...rom,
          navn: navnPåRom.get(rom.romnummer) ?? null,
        })),
      }),
    );
  },
);

export const interesseMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/interesse`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const body = (await request.json()) as InteresseDTO & {
      interessert?: boolean;
    };
    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    const par = {
      personTreffId: body.personTreffId,
      arbeidsgiverTreffId: body.arbeidsgiverTreffId,
    };
    const valideringsfeil = validerPar(
      request,
      treffId,
      treffgjennomføring,
      par,
    );
    if (valideringsfeil) return valideringsfeil;

    const harVurdering = treffgjennomføring.vurderinger.some((vurdering) =>
      erSammePar(vurdering, par),
    );
    if (body.interessert !== true && harVurdering) {
      return feilrespons(
        'Jobbsøkeren har en registrert vurdering hos arbeidsgiveren, og interessen kan derfor ikke fjernes.',
        409,
        {
          hint: 'Nullstill vurderingen av jobbsøkeren hos denne arbeidsgiveren først.',
        },
      );
    }

    const interesser = oppdaterPar(
      treffgjennomføring.interesser,
      par,
      body.interessert === true,
    );
    // Som MatchingService.speilInteresseIFordeling: bare WorkOp har intervjufordeling.
    const fordelingErEtablert =
      erWorkOp(treffId) &&
      (treffgjennomføring.intervjufordelinger.length > 0 ||
        erMinst(treffgjennomføring.gjeldendeSteg, 'FORDELING'));

    const intervjufordelinger = fordelingErEtablert
      ? body.interessert
        ? leggTilPersonSistInkludert(
            treffgjennomføring.intervjufordelinger,
            par.personTreffId,
            par.arbeidsgiverTreffId,
          )
        : fjernPersonFraIntervjufordelinger(
            treffgjennomføring.intervjufordelinger,
            par.personTreffId,
            par.arbeidsgiverTreffId,
          )
      : treffgjennomføring.intervjufordelinger;
    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        interesser,
        intervjufordelinger,
        gjeldendeSteg: senesteSteg(
          treffgjennomføring.gjeldendeSteg,
          'INTERESSE',
        ),
      }),
    );
  },
);

export const intervjufordelingMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/intervjufordeling`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const workOpFeil = validerWorkOp(treffId);
    if (workOpFeil) return workOpFeil;

    const resultat = ArbeidsgiverIntervjufordelingSchema.safeParse(
      await request.json(),
    );
    if (!resultat.success) {
      return feilrespons('Ugyldig intervjufordeling.', 400);
    }

    const fordeling = resultat.data;
    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    if (
      !arbeidsgiverIderForTreff(request, treffId).includes(
        fordeling.arbeidsgiverTreffId,
      )
    ) {
      return feilrespons('Arbeidsgiveren deltar ikke på treffet.', 409);
    }

    const interessertePersonTreffIder = treffgjennomføring.interesser
      .filter(
        (interesse) =>
          interesse.arbeidsgiverTreffId === fordeling.arbeidsgiverTreffId,
      )
      .map((interesse) => interesse.personTreffId);
    const fordeltePersonTreffIder = [
      ...fordeling.inkludertePersonTreffIder,
      ...fordeling.ekskludertePersonTreffIder,
    ];
    if (
      interessertePersonTreffIder.length !== fordeltePersonTreffIder.length ||
      interessertePersonTreffIder.some(
        (personTreffId) => !fordeltePersonTreffIder.includes(personTreffId),
      )
    ) {
      return feilrespons(
        'Fordelingen må inneholde alle registrerte interesser.',
        409,
      );
    }
    if (
      fordeltePersonTreffIder.some(
        (personTreffId) => !treffgjennomføring.oppmøte.includes(personTreffId),
      )
    ) {
      return feilrespons(
        'Fordelingen inneholder en jobbsøker uten oppmøte.',
        409,
      );
    }

    const intervjufordelinger = [
      ...treffgjennomføring.intervjufordelinger.filter(
        (eksisterendeFordeling) =>
          eksisterendeFordeling.arbeidsgiverTreffId !==
          fordeling.arbeidsgiverTreffId,
      ),
      fordeling,
    ];
    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        intervjufordelinger,
        gjeldendeSteg: senesteSteg(
          treffgjennomføring.gjeldendeSteg,
          'FORDELING',
        ),
      }),
    );
  },
);

export const fordelIntervjuerMSWHandler = postMock(
  `${TREFFGJENNOMFØRING_STI}/intervjufordeling/fordel`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const workOpFeil = validerWorkOp(treffId);
    if (workOpFeil) return workOpFeil;

    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    const intervjufordelinger = fordelIntervjuerForenklet(
      treffgjennomføring,
      arbeidsgiverIderForTreff(request, treffId),
    ).filter((fordeling) =>
      Boolean(
        fordeling.inkludertePersonTreffIder.length ||
        fordeling.ekskludertePersonTreffIder.length,
      ),
    );

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        intervjufordelinger,
        gjeldendeSteg: senesteSteg(
          treffgjennomføring.gjeldendeSteg,
          'FORDELING',
        ),
      }),
    );
  },
);

export const vurderingerMSWHandler = putMock(
  `${OPPFOLGING_STI}/vurderinger`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const resultat = VurderingSchema.safeParse(await request.json());
    if (!resultat.success) {
      return feilrespons('Ugyldig vurdering.', 400);
    }

    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    const vurdering = resultat.data;
    const valideringsfeil = validerPar(
      request,
      treffId,
      treffgjennomføring,
      vurdering,
    );
    if (valideringsfeil) return valideringsfeil;

    const andreVurderinger = treffgjennomføring.vurderinger.filter(
      (eksisterendeVurdering) => !erSammePar(eksisterendeVurdering, vurdering),
    );
    const vurderinger = harVurderingsinnhold(vurdering)
      ? [...andreVurderinger, vurdering]
      : andreVurderinger;

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        vurderinger,
        gjeldendeSteg: senesteSteg(
          treffgjennomføring.gjeldendeSteg,
          'VURDERING',
        ),
      }),
    );
  },
);

export const stegMSWHandler = putMock(
  `${TREFFGJENNOMFØRING_STI}/steg`,
  async ({ params, request }) => {
    const treffId = treffIdFra(params);
    const body = (await request.json()) as { steg?: GjeldendeSteg };
    if (!body.steg || !STEG_REKKEFØLGE.includes(body.steg)) {
      return feilrespons('Ugyldig steg.', 400);
    }

    const treffgjennomføring = hentTreffgjennomføring(request, treffId);
    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        gjeldendeSteg: senesteSteg(treffgjennomføring.gjeldendeSteg, body.steg),
      }),
    );
  },
);
