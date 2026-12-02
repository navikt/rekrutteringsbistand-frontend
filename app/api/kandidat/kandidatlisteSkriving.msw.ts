import { KandidatAPI } from '@/app/api/api-routes';
import { postMock, putMock } from '@/mocks/mockUtils';
import { HttpResponse } from 'msw';

const kandidatlister = `${KandidatAPI.internUrl}/veileder/kandidatlister/:kandidatlisteId`;
const ingenInnhold = () => new HttpResponse(null, { status: 204 });

export const kandidatlisteSkrivingMSWHandlers = [
  putMock(`${kandidatlister}/status`, ingenInnhold),
  putMock(`${kandidatlister}/kandidater/:kandidatnr/status`, ingenInnhold),
  putMock(`${kandidatlister}/kandidater/:kandidatnr/utfall`, ingenInnhold),
  putMock(`${kandidatlister}/kandidater/:kandidatnr/arkivert`, ingenInnhold),
  postMock(`${kandidatlister}/deltekandidater`, ingenInnhold),
  putMock(
    `${KandidatAPI.internUrl}/veileder/kandidat/arbeidsgiverliste/:kandidatlisteId/:kandidatnr`,
    ingenInnhold,
  ),
  putMock(
    `${kandidatlister}/formidlingeravusynligkandidat/:formidlingId/utfall`,
    ingenInnhold,
  ),
];
