'use client';

import { useRekrutteringstreff } from '@/app/api/rekrutteringstreff/[...slug]/useRekrutteringstreff';
import Rekrutteringstreff from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/Rekrutteringstreff';
import { useErTreffEier } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/_ui/useErTreffEier';
import RekrutteringstreffForm from '@/app/rekrutteringstreff/[rekrutteringstreffId]/rediger/_ui/forms/RekrutteringstreffForm';
import { useRekrutteringstreffContext } from '@/app/rekrutteringstreff/_providers/RekrutteringstreffContext';
import { RekrutteringstreffKategori } from '@/app/rekrutteringstreff/_types/constants';
import { ReactNode } from 'react';

export default function RedigerTilgang({ children }: { children: ReactNode }) {
  const { rekrutteringstreffId } = useRekrutteringstreffContext();
  const { data: treff } = useRekrutteringstreff(rekrutteringstreffId);
  const erTreffEier = useErTreffEier();

  if (
    !treff ||
    (treff.kategori === RekrutteringstreffKategori.WORKOP && !erTreffEier)
  ) {
    return <Rekrutteringstreff />;
  }

  return <RekrutteringstreffForm>{children}</RekrutteringstreffForm>;
}
