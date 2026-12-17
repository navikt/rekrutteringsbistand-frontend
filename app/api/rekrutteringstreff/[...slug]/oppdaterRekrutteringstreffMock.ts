import { RekrutteringstreffUtenHendelserDTO } from './useRekrutteringstreff';
import { testbrukere } from '@/app/api/rekrutteringstreff/eierOgKontorMock';
import {
  RekrutteringstreffKategori,
  RekrutteringstreffStatus,
} from '@/app/rekrutteringstreff/_types/constants';

export const oppdaterRekrutteringstreffMock = (
  id: string,
): RekrutteringstreffUtenHendelserDTO => {
  return {
    id,
    tittel: 'Oppdatert tittel',
    beskrivelse: 'Oppdatert beskrivelse',
    fraTid: '2025-06-15T09:30:00+02:00',
    tilTid: '2025-06-15T11:30:00+02:00',
    svarfrist: '2025-06-01T12:00:00+02:00',
    gateadresse: 'Malmøgata 1',
    postnummer: '0284',
    poststed: 'Oslo',
    kommune: 'Oslo',
    kommunenummer: '0301',
    fylke: 'Oslo',
    fylkesnummer: '03',
    kategori: RekrutteringstreffKategori.REKRUTTERINGSTREFF,
    status: RekrutteringstreffStatus.UTKAST,
    opprettetAvPersonNavident: 'A123456',
    opprettetAvNavkontorEnhetId: '0318',
    opprettetAvTidspunkt: '2025-10-08T09:35:42+02:00',
    antallArbeidsgivere: 4,
    antallJobbsøkere: 7,
    antallJobbsøkereSvartJa: 3,
    antallJobbsøkereFåttJobb: 1,
    eierOgKontor: [
      testbrukere.anna,
      testbrukere.bjørn,
      testbrukere.utenNavn,
      testbrukere.innlogget,
    ],
    sistEndret: '2025-10-11T10:37:28+02:00',
    sistEndretAv: 'A123456',
    synligISøk: true,
  };
};
