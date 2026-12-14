'use client';
import { Roller } from '@/components/tilgangskontroll/roller';
import { useApplikasjonContext } from '@/providers/ApplikasjonContext';
import { getMiljø, Miljø } from '@/util/miljø';

export interface WorkOpPilottilgangProps {
  children: React.ReactNode;
  skjulInnhold?: boolean;
}

const pilotkontorProd = [
  '0704', // Tønsberg
];

const pilotkontorDev = [
  '1001', // Kristiansand
  '0403', // Hamar
  //'0602', // Drammen
  '0135', // Råde
  //'0211', // Vestby
  '0300', // Oslo
  '1124', // Sola
];

export default function WorkOpPilottilgang({
  children,
  skjulInnhold,
}: WorkOpPilottilgangProps) {
  const { valgtNavKontor, harRolle } = useApplikasjonContext();
  const pilottilgangDev =
    harRolle([Roller.AD_GRUPPE_REKRUTTERINGSBISTAND_ARBEIDSGIVERRETTET]) &&
    valgtNavKontor?.navKontor &&
    pilotkontorDev.includes(valgtNavKontor.navKontor);

  const pilottilgangProd =
    harRolle([Roller.AD_GRUPPE_REKRUTTERINGSBISTAND_ARBEIDSGIVERRETTET]) &&
    valgtNavKontor?.navKontor &&
    pilotkontorProd.includes(valgtNavKontor.navKontor);

  if (getMiljø() === Miljø.ProdGcp) {
    if (
      harRolle([Roller.AD_GRUPPE_REKRUTTERINGSBISTAND_UTVIKLER]) ||
      pilottilgangProd
    ) {
      return children;
    }
  } else if (getMiljø() === Miljø.DevGcp) {
    if (
      harRolle([Roller.AD_GRUPPE_REKRUTTERINGSBISTAND_UTVIKLER]) ||
      pilottilgangDev
    ) {
      return children;
    }
  } else if (getMiljø() === Miljø.Lokalt) {
    return children;
  }

  if (skjulInnhold) {
    return null;
  }
  return <div className='mx-auto mt-15'>Du har ikke tilgang til WorkOp.</div>;
}
