import { RekrutteringstreffAPI } from '@/app/api/api-routes';
import { mockHentArbeidsgivereForTreff } from '@/app/api/rekrutteringstreff/[...slug]/arbeidsgivere/arbeidsgivereMockBackend';
import { rekrutteringstreffMock } from '@/app/api/rekrutteringstreff/[...slug]/rekrutteringstreffMock';
import {
  harRegistreringer,
  tellRegistreringer,
} from '@/app/api/rekrutteringstreff/[...slug]/treffgjennomføring/registreringer';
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
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';
import { getMock, postMock, putMock } from '@/mocks/mockUtils';
import { HttpResponse } from 'msw';

//TODO: Vurder om denne bør forenkles etter produksjonssetting, om vi kan bruke mer statiske data i mock da, som er enklere å vedlikeholde.

const TREFFGJENNOMFØRING_OG_OPPFOLGING_STI = `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/treffgjennomforing-og-oppfolging`;
const TREFFGJENNOMFØRING_STI = `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/treffgjennomforing`;
const OPPFOLGING_STI = `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/oppfolging`;

const WORKOP_TREFF_ID = 'workop';
const STANDARD_STARTTIDSPUNKT = '10:00';
const STANDARD_VARIGHET_MINUTTER = 10;
const ANTALL_FREMMØTTE = 20;

const feilrespons = (
  feil: string,
  status: number,
  ekstra: Record<string, unknown> = {},
) => HttpResponse.json({ feil, ...ekstra }, { status });

const treffIdFra = (
  params: Record<string, string | readonly string[] | undefined>,
) => params.rekrutteringstreffId as string;

const erWorkOp = (rekrutteringstreffId: string) =>
  rekrutteringstreffMock(rekrutteringstreffId).kategori ===
  RekrutteringstreffKategori.WORKOP;

const validerWorkOp = (rekrutteringstreffId: string) =>
  erWorkOp(rekrutteringstreffId)
    ? null
    : feilrespons('Endepunktet er bare tilgjengelig for WorkOp-treff.', 400);

const lagFremmøttePersonTreffIder = () =>
  Array.from(
    { length: ANTALL_FREMMØTTE },
    (_, indeks) => `mock-js-${String(indeks + 1).padStart(3, '0')}`,
  );

const lagTreffgjennomføringStartdata = (
  rekrutteringstreffId: string,
  arbeidsgiverTreffIder: string[],
): TreffgjennomføringDTO => {
  const fremmøtte =
    rekrutteringstreffId === WORKOP_TREFF_ID
      ? lagFremmøttePersonTreffIder()
      : [];
  const antallRom = Math.max(arbeidsgiverTreffIder.length, 1);
  // De fremmøtte er registrert på et WorkOp-treff med arbeidsgivere, så de har allerede rom.
  const romfordeling =
    erWorkOp(rekrutteringstreffId) &&
    fremmøtte.length > 0 &&
    arbeidsgiverTreffIder.length > 0
      ? startRomfordeling(fremmøtte, antallRom, arbeidsgiverTreffIder)
      : { rom: [], arbeidsgiverRekkefølge: [] };

  return {
    rekrutteringstreffId,
    gjeldendeSteg: 'OPPMØTE',
    antallRom,
    starttidspunkt: STANDARD_STARTTIDSPUNKT,
    varighetPerMøteMinutter: STANDARD_VARIGHET_MINUTTER,
    oppmøte: fremmøtte,
    deltakernummer: fremmøtte.map((personTreffId, indeks) => ({
      personTreffId,
      deltakernummer: indeks + 1,
    })),
    ...romfordeling,
    interesser: [],
    intervjufordelinger: [],
    vurderinger: [],
  };
};

const STEG_REKKEFØLGE = GjeldendeStegSchema.options;

const erMinst = (steg: GjeldendeSteg, grense: GjeldendeSteg) =>
  STEG_REKKEFØLGE.indexOf(steg) >= STEG_REKKEFØLGE.indexOf(grense);

const senesteSteg = (
  nåværende: GjeldendeSteg,
  minst: GjeldendeSteg,
): GjeldendeSteg => (erMinst(nåværende, minst) ? nåværende : minst);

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
  treffgjennomføringStore.get(byggMswScopeKey(request, treffId)) ??
  lagTreffgjennomføringStartdata(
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
            arbeidsgiverIderForTreff(request, treffId),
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
    const rom = fordelJobbsøkerePåRom(
      treffgjennomføring.oppmøte,
      treffgjennomføring.antallRom,
    );

    return HttpResponse.json(
      lagre(request, treffId, {
        ...treffgjennomføring,
        rom,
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
