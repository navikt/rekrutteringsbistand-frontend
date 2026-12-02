const tilObjekt = (detaljer: unknown): Record<string, unknown> | null => {
  if (typeof detaljer === 'object' && detaljer !== null) {
    return detaljer as Record<string, unknown>;
  }
  if (typeof detaljer === 'string') {
    try {
      const parsed = JSON.parse(detaljer);
      return typeof parsed === 'object' && parsed !== null ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
};

/** Henter `feilkode` fra backend-svaret (objekt eller JSON-streng), hvis den finnes. */
export const hentBackendFeilkode = (detaljer: unknown): string | undefined => {
  const feilkode = tilObjekt(detaljer)?.feilkode;
  return typeof feilkode === 'string' ? feilkode : undefined;
};
