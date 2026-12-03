import { useJobbsøkerContext } from '@/app/kandidat/[kandidatNr]/jobbsøker-visning/JobbsøkerContext';
import { filtrerbareInnsatsgrupper } from '@/app/kandidat/_ui/innsatsgrupper';
import TekstMedIkon from '@/components/TekstMedIkon';
import { formaterNorskDato } from '@/util/dato';
import {
  CandleIcon,
  EnvelopeClosedIcon,
  HandHeartIcon,
  LocationPinIcon,
  PersonIcon,
  PhoneIcon,
} from '@navikt/aksel-icons';
import { CopyButton, Heading } from '@navikt/ds-react';
import { differenceInYears } from 'date-fns';
import * as React from 'react';

export default function OversiktHeader() {
  const { kandidatData } = useJobbsøkerContext();
  return (
    <div>
      <Heading size='medium'>
        {kandidatData.fornavn} {kandidatData.etternavn}
      </Heading>

      <div className='flex flex-wrap items-center gap-4'>
        <div className={'flex flex-row items-center'}>
          <TekstMedIkon
            ikon={<CandleIcon aria-hidden />}
            tekst={`Født ${formaterNorskDato({ dato: kandidatData.fodselsdato, visning: 'kortMåned' })} (${kandidatData.fodselsdato && differenceInYears(new Date(), kandidatData.fodselsdato)}år)`}
          />
          <CopyButton
            copyText={`${kandidatData.fodselsnummer}`}
            text={`f.nr. ${kandidatData.fodselsnummer}`}
            activeText='Fødselsnummer kopiert!'
            iconPosition={'right'}
            className='text-ax-text-neutral-subtle px-2 py-1 text-left [&_span]:font-normal'
          />
        </div>
        <TekstMedIkon
          ikon={<LocationPinIcon aria-hidden />}
          tekst={
            [
              kandidatData.adresselinje1,
              kandidatData.postnummer,
              kandidatData.poststed,
            ]
              .filter(Boolean)
              .join(', ') || null
          }
        />
        <TekstMedIkon
          ikon={<EnvelopeClosedIcon aria-hidden />}
          tekst={kandidatData.epostadresse}
        />
        <TekstMedIkon
          ikon={<PhoneIcon aria-hidden />}
          tekst={kandidatData.telefon}
        />
        <TekstMedIkon
          ikon={<HandHeartIcon aria-hidden />}
          tekst={
            kandidatData.innsatsgruppe
              ? filtrerbareInnsatsgrupper[kandidatData.innsatsgruppe]?.label
              : ''
          }
        />
        <TekstMedIkon
          ikon={<PersonIcon aria-hidden />}
          tekst={`Veileder: ${kandidatData.veilederVisningsnavn || 'Ukjent veileder'} ${kandidatData.veilederIdent ? `(${kandidatData.veilederIdent})` : 'N/A'} ${kandidatData.veilederEpost || ''}`.trim()}
        />
      </div>
    </div>
  );
}
