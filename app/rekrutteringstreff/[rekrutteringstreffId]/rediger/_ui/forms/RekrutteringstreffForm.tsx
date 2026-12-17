'use client';

import { OppdaterRekrutteringstreffSchema } from '@/app/api/rekrutteringstreff/[...slug]/mutations';
import { RekrutteringstreffDTO } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import { useRekrutteringstreffData } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/useRekrutteringstreffData';
import { zodResolver } from '@hookform/resolvers/zod';
import { format, parseISO } from 'date-fns';
import { ReactNode, useEffect, useRef } from 'react';
import { FormProvider, useForm, Resolver } from 'react-hook-form';

export type RekrutteringstreffFormValues = {
  tittel?: string;
  gateadresse?: string | null;
  postnummer?: string | null;
  poststed?: string | null;
  fylke?: string | null;
  fylkesnummer?: string | null;
  kommune?: string | null;
  kommunenummer?: string | null;
  htmlContent?: string;
  tittelKiFeil?: boolean;
  tittelKiSjekket?: boolean;
  tittelKiLoggId?: string | null;
  htmlContentKiFeil?: boolean;
  htmlContentKiSjekket?: boolean;
  htmlContentKiLoggId?: string | null;
  fraDato?: Date | null;
  fraTid?: string;
  tilDato?: Date | null;
  tilTid?: string;
  svarfristDato?: Date | null;
  svarfristTid?: string;
  synligISøk?: boolean | null;
};

export default function RekrutteringstreffForm({
  children,
}: {
  children: ReactNode;
}) {
  const { treff } = useRekrutteringstreffData();

  const methods = useForm<RekrutteringstreffFormValues>({
    resolver: zodResolver(
      OppdaterRekrutteringstreffSchema,
    ) as unknown as Resolver<RekrutteringstreffFormValues>,
    defaultValues: {},
  });

  const lastHydratedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!treff) return;
    const currentId = treff?.id ?? null;
    if (lastHydratedIdRef.current === currentId) return;
    methods.reset({
      ...methods.getValues(),
      ...tilFormValues(treff),
    });
    lastHydratedIdRef.current = currentId;
  }, [treff, methods]);

  return <FormProvider {...methods}>{children}</FormProvider>;
}

function tilFormValues(
  treff: RekrutteringstreffDTO,
): RekrutteringstreffFormValues {
  const fra = treff.fraTid ? parseISO(treff.fraTid) : null;
  const til = treff.tilTid ? parseISO(treff.tilTid) : null;
  const svarfrist = treff.svarfrist ? parseISO(treff.svarfrist) : null;

  const dateOnly = (d: Date | null) =>
    d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null;

  const fraDato = dateOnly(fra);
  const tilDato = dateOnly(til);
  const svarfristDato = dateOnly(svarfrist);

  return {
    tittel: treff.tittel,
    gateadresse: treff.gateadresse,
    postnummer: treff.postnummer,
    poststed: treff.poststed,

    fraDato,
    fraTid: fra ? format(fra, 'HH:mm') : '10:00',
    tilDato,
    tilTid: til ? format(til, 'HH:mm') : '11:00',

    svarfristDato,
    svarfristTid: svarfrist ? format(svarfrist, 'HH:mm') : '10:00',

    synligISøk: treff.synligISøk,
  };
}
