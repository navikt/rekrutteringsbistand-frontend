'use client';

import {
  Aldersgruppe,
  AntallPerKategoriPerFilterDTO,
} from '@/app/api/kandidat/schema.zod';
import {
  parseAsArrayOf,
  parseAsInteger,
  parseAsString,
  parseAsStringEnum,
  useQueryState,
  useQueryStates,
} from 'nuqs';
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type FC,
  type ReactNode,
} from 'react';

enum KandidatlisteFilterParam {
  SIDE = 'kandidatSide',
  ANTALL = 'kandidatlisteAntall',
  SORTERING = 'kandidatlisteSortering',
  INTERN_STATUS = 'kandidatlsiteInternStatus',
  VIS_SLETTEDE = 'visSlettedeKandidater',
  HENDELSE_TYPE = 'kandidatlisteHendelseType',
  ALDERSGRUPPE = 'kandidatlisteAldersgruppe',
}

const aldersgruppeVerdier = Object.values(Aldersgruppe);

const aldersgruppeLabels: Record<Aldersgruppe, string> = {
  [Aldersgruppe.UNDER_30]: 'Under 30',
  [Aldersgruppe.OVER_30]: 'Over 30',
};

export const aldersgruppeLabel = (verdi: string): string =>
  aldersgruppeLabels[verdi as Aldersgruppe] ?? verdi;

export enum KandidatlisteSortering {
  NAVN_ASC = 'navn-asc',
  NAVN_DESC = 'navn-desc',
  LAGT_TIL_ASC = 'lagt-til-asc',
  LAGT_TIL_DESC = 'lagt-til-desc',
  HENDELSE_ASC = 'hendelse-asc',
  HENDELSE_DESC = 'hendelse-desc',
  VARSEL_ASC = 'varsel-asc',
  VARSEL_DESC = 'varsel-desc',
  INTERN_STATUS_ASC = 'intern-status-asc',
  INTERN_STATUS_DESC = 'intern-status-desc',
}

export interface KandidatlisteFilterContextProps {
  fritekstSøk: string;
  setFritekstSøk: (val: string) => void;
  side: number;
  setSide: (val: number) => void;
  visAntall: number;
  setVisAntall: (val: number) => void;
  sortering: string;
  setSortering: (val: string) => void;
  internStatus: string[];
  setInternStatus: (val: string[]) => void;
  visSlettede: string;
  setVisSlettede: (val: string) => void;
  hendelseFilter: string[];
  setHendelseFilter: (val: string[]) => void;
  aldersgruppe: Aldersgruppe[];
  setAldersgruppe: (val: string[]) => void;
  antallPerKategoriPerFilter: AntallPerKategoriPerFilterDTO;
  setAntallPerKategoriPerFilter: (val: AntallPerKategoriPerFilterDTO) => void;
}

const KandidatlisteFilterContext = createContext<
  KandidatlisteFilterContextProps | undefined
>(undefined);

export interface KandidatlisteFilterContextProviderProps {
  children?: ReactNode | undefined;
}

export const KandidatlisteFilterContextProvider: FC<
  KandidatlisteFilterContextProviderProps
> = ({ children }) => {
  const [sortering, setSortering] = useQueryState(
    KandidatlisteFilterParam.SORTERING,
    {
      defaultValue: '',
      clearOnDefault: true,
    },
  );

  const [fritekstSøk, setFritekstSøk] = useState<string>('');

  const [kandidatlisteFilterState, setKandidatlisteFilterState] =
    useQueryStates(
      {
        side: parseAsInteger
          .withDefault(1)
          .withOptions({ clearOnDefault: true }),
        aldersgruppe: parseAsArrayOf(parseAsStringEnum(aldersgruppeVerdier))
          .withDefault([])
          .withOptions({ clearOnDefault: true }),
      },
      {
        urlKeys: {
          side: KandidatlisteFilterParam.SIDE,
          aldersgruppe: KandidatlisteFilterParam.ALDERSGRUPPE,
        },
      },
    );

  const { side, aldersgruppe } = kandidatlisteFilterState;

  const setSide = useCallback(
    (val: number) => {
      void setKandidatlisteFilterState({ side: val });
    },
    [setKandidatlisteFilterState],
  );

  const [visAntall, setVisAntall] = useQueryState(
    KandidatlisteFilterParam.ANTALL,
    parseAsInteger.withDefault(25).withOptions({ clearOnDefault: true }),
  );

  const [internStatus, setInternStatus] = useQueryState<string[]>(
    KandidatlisteFilterParam.INTERN_STATUS,
    parseAsArrayOf(parseAsString)
      .withDefault([])
      .withOptions({ clearOnDefault: true }),
  );

  const [hendelseFilter, setHendelseFilter] = useQueryState<string[]>(
    KandidatlisteFilterParam.HENDELSE_TYPE,
    parseAsArrayOf(parseAsString)
      .withDefault([])
      .withOptions({ clearOnDefault: true }),
  );

  const setAldersgruppe = useCallback(
    (val: string[]) => {
      void setKandidatlisteFilterState({
        aldersgruppe: val.filter((verdi): verdi is Aldersgruppe =>
          aldersgruppeVerdier.includes(verdi as Aldersgruppe),
        ),
        side: 1,
      });
    },
    [setKandidatlisteFilterState],
  );

  const [visSlettede, setVisSlettede] = useQueryState<string>(
    KandidatlisteFilterParam.VIS_SLETTEDE,
    parseAsString.withDefault('false').withOptions({ clearOnDefault: true }),
  );

  const [antallPerKategoriPerFilter, setAntallPerKategoriPerFilter] =
    useState<AntallPerKategoriPerFilterDTO>({
      internStatus: {},
      visSlettede: {},
      kandidatlisteHendelseType: {},
    });

  return (
    <KandidatlisteFilterContext.Provider
      value={{
        sortering,
        setSortering,
        side,
        setSide,
        visAntall,
        setVisAntall,
        internStatus,
        setInternStatus,
        fritekstSøk,
        setFritekstSøk,
        visSlettede,
        setVisSlettede,
        hendelseFilter,
        setHendelseFilter,
        aldersgruppe,
        setAldersgruppe,
        antallPerKategoriPerFilter,
        setAntallPerKategoriPerFilter,
      }}
    >
      {children}
    </KandidatlisteFilterContext.Provider>
  );
};

export const useKandidatlisteFilterContext = () => {
  const context = useContext(KandidatlisteFilterContext);
  if (context === undefined) {
    throw new Error(
      'KandidatlisteFilterContext must be used within a KandidatlisteFilterContextProvider',
    );
  }
  return context;
};
