import {
  aldersgruppeLabel,
  useKandidatlisteFilterContext,
} from './KandidatlisteFilterContext';
import FilterChip from '@/components/filter/FilterChip';
import TømFiltre from '@/components/filter/TømFiltre';
import { Chips } from '@navikt/ds-react';

export default function KandidatlisteChips() {
  const filter = useKandidatlisteFilterContext();

  return (
    <div className='relative mt-4 w-full'>
      <Chips>
        <div className='flex flex-row flex-wrap gap-2 pb-2'>
          {Object.values(filter).some(
            (value) => Array.isArray(value) && value.length > 0,
          ) && <TømFiltre exlude={['stillingFane']} />}

          {filter.hendelseFilter && (
            <FilterChip
              type={filter.hendelseFilter}
              setVerdi={filter.setHendelseFilter}
            />
          )}
          {filter.internStatus && (
            <FilterChip
              type={filter.internStatus}
              setVerdi={filter.setInternStatus}
            />
          )}
          {filter.aldersgruppe.length > 0 && (
            <FilterChip
              type={filter.aldersgruppe}
              setVerdi={filter.setAldersgruppe}
              mapVerdiNavn={aldersgruppeLabel}
            />
          )}
        </div>
      </Chips>
    </div>
  );
}
