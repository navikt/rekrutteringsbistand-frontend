import {
  mockHentArbeidsgivereForTreff,
  mockOpprettArbeidsgiver,
  mockSlettArbeidsgiver,
} from './arbeidsgivereMockBackend';
import { RekrutteringstreffAPI } from '@/app/api/api-routes';
import { MOCK_NÅ } from '@/mocks/datoKonstanter';
import { deleteMock, getMock, postMock } from '@/mocks/mockUtils';
import { HttpResponse } from 'msw';
import { z } from 'zod';

const OpprettArbeidsgiverSchema = z.object({
  organisasjonsnummer: z.string(),
  navn: z.string(),
  gateadresse: z.string().nullish(),
  postnummer: z.string().nullish(),
  poststed: z.string().nullish(),
});

export const rekrutteringstreffArbeidsgivereMSWHandler = getMock(
  `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/arbeidsgiver`,
  ({ params, request }) =>
    HttpResponse.json(
      mockHentArbeidsgivereForTreff(
        request,
        params.rekrutteringstreffId as string,
      ),
    ),
);

export const opprettArbeidsgiverMSWHandler = postMock(
  `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/arbeidsgiver`,
  async ({ params, request }) => {
    const resultat = OpprettArbeidsgiverSchema.safeParse(await request.json());
    if (!resultat.success) {
      return HttpResponse.json(
        { feil: 'Ugyldig arbeidsgiver.' },
        { status: 400 },
      );
    }
    const opprettet = mockOpprettArbeidsgiver(
      request,
      params.rekrutteringstreffId as string,
      resultat.data,
    );
    return HttpResponse.json(opprettet, { status: 201 });
  },
);

export const slettArbeidsgiverMSWHandler = deleteMock(
  `${RekrutteringstreffAPI.internUrl}/:rekrutteringstreffId/arbeidsgiver/:arbeidsgiverId`,
  ({ params, request }) => {
    const resultat = mockSlettArbeidsgiver(
      request,
      params.rekrutteringstreffId as string,
      params.arbeidsgiverId as string,
    );
    if (resultat.status === 204) {
      return new HttpResponse(null, { status: 204 });
    }
    if (resultat.status === 409) {
      const felles = {
        type: 'about:blank',
        title: resultat.tittel,
        status: resultat.status,
        detail: resultat.feil,
        instance: new URL(request.url).pathname,
        timestamp: MOCK_NÅ.toISOString().slice(0, -1),
        traceid: '00000000000000000000000000000000',
        feil: resultat.feil,
      };
      return HttpResponse.json(
        resultat.tittel === 'SisteArbeidsgiverKanIkkeSlettesException'
          ? felles
          : {
              ...felles,
              hint: resultat.hint,
              personerIRom: resultat.personerIRom,
              interesser: resultat.interesser,
              intervjufordelinger: resultat.intervjufordelinger,
              vurderinger: resultat.vurderinger,
            },
        { status: resultat.status },
      );
    }
    const { status, ...feil } = resultat;
    return HttpResponse.json(feil, { status });
  },
);
