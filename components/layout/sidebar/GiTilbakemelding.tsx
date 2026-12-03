import { TilbakemeldingKategori } from '@/app/api/bruker/tilbakemeldinger/typer';
import { sendTilbakemelding } from '@/app/api/bruker/tilbakemeldinger/useTilbakemeldinger';
import { useSidebar } from '@/components/ui/sidebar';
import { useApplikasjonContext } from '@/providers/ApplikasjonContext';
import { PersonChatIcon } from '@navikt/aksel-icons';
import {
  Alert,
  BodyShort,
  Button,
  Popover,
  Radio,
  RadioGroup,
  Select,
  Textarea,
} from '@navikt/ds-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { createPortal } from 'react-dom';

const kategoriTilLabel: Record<TilbakemeldingKategori, string> = {
  [TilbakemeldingKategori.Rekrutteringstreff]: 'Rekrutteringstreff',
  [TilbakemeldingKategori.Stillingsoppdrag]: 'Stillingsoppdrag',
  [TilbakemeldingKategori.Etterregistreringer]: 'Etterregistreringer',
  [TilbakemeldingKategori.Jobbsøker]: 'Jobbsøker',
  [TilbakemeldingKategori.Annet]: 'Annet',
};

const detekterKategori = (pathname: string): TilbakemeldingKategori => {
  if (pathname.startsWith('/rekrutteringstreff'))
    return TilbakemeldingKategori.Rekrutteringstreff;
  if (pathname.startsWith('/stilling'))
    return TilbakemeldingKategori.Stillingsoppdrag;
  if (pathname.startsWith('/etterregistrering'))
    return TilbakemeldingKategori.Etterregistreringer;
  if (pathname.startsWith('/kandidat')) return TilbakemeldingKategori.Jobbsøker;
  return TilbakemeldingKategori.Annet;
};

const GiTilbakemelding = () => {
  const [openState, setOpenState] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [tekst, setTekst] = useState('');
  const [sendMedIdent, setSendMedIdent] = useState<boolean | null>(null);
  const [status, setStatus] = useState<'idle' | 'sender' | 'sendt' | 'feil'>(
    'idle',
  );
  const pathname = usePathname();
  const [kategori, setKategori] = useState<TilbakemeldingKategori>(
    detekterKategori(pathname),
  );

  const { open } = useSidebar();
  const { brukerData } = useApplikasjonContext();

  const lukk = () => {
    setOpenState(false);
    setAnchorEl(null);
  };

  const nullstill = () => {
    setTekst('');
    setSendMedIdent(null);
    setStatus('idle');
    setKategori(detekterKategori(pathname));
  };

  const handleSend = async () => {
    if (!tekst.trim() || sendMedIdent === null) return;
    setStatus('sender');
    try {
      await sendTilbakemelding({
        tilbakemelding: tekst.trim(),
        kategori,
        navn: sendMedIdent ? brukerData.ident : null,
      });
      setStatus('sendt');
      setTimeout(() => {
        lukk();
        nullstill();
      }, 2000);
    } catch {
      setStatus('feil');
    }
  };

  return (
    <>
      <Button
        data-color='neutral'
        size='small'
        onClick={(event) => {
          if (openState) {
            lukk();
            return;
          }
          setAnchorEl(event.currentTarget);
          setOpenState(true);
          nullstill();
        }}
        aria-expanded={openState}
        variant='tertiary'
        icon={<PersonChatIcon aria-hidden />}
        className={open ? 'w-full justify-start text-left' : ''}
      >
        {open && 'Gi tilbakemelding'}
      </Button>
      {openState &&
        createPortal(
          <Popover open={openState} onClose={lukk} anchorEl={anchorEl}>
            <Popover.Content className='flex w-[360px] flex-col gap-4'>
              {status === 'sendt' ? (
                <Alert variant='success' size='small'>
                  Takk for tilbakemeldingen!
                </Alert>
              ) : (
                <>
                  <BodyShort weight='semibold'>Gi oss tilbakemelding</BodyShort>
                  <BodyShort size='small'>
                    Ikke skriv personopplysninger her. Bruk heller{' '}
                    <strong>Porten</strong> dersom du trenger å dele sensitive
                    opplysninger eller trenger hjelp med en spesifikk sak.
                  </BodyShort>
                  <Textarea
                    label='Tilbakemelding'
                    hideLabel
                    placeholder='Skriv din tilbakemelding her...'
                    value={tekst}
                    onChange={(e) => setTekst(e.target.value.slice(0, 300))}
                    maxLength={300}
                    minRows={3}
                    maxRows={6}
                    size='small'
                  />
                  <Select
                    label='Kategori'
                    size='small'
                    value={kategori}
                    onChange={(e) =>
                      setKategori(e.target.value as TilbakemeldingKategori)
                    }
                  >
                    {Object.entries(kategoriTilLabel).map(([verdi, label]) => (
                      <option key={verdi} value={verdi}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <RadioGroup
                    legend='Velg hvordan du vil sende tilbakemeldingen'
                    size='small'
                    value={sendMedIdent}
                    onChange={setSendMedIdent}
                  >
                    <Radio value={true}>Send med Nav-ident</Radio>
                    <Radio value={false}>Send anonymt</Radio>
                  </RadioGroup>
                  {sendMedIdent && (
                    <BodyShort size='small' className='text-text-subtle'>
                      Jeg samtykker til at jeg sender Nav-ident med
                      tilbakemeldingen slik at jeg kan bli kontaktet ved behov
                      for oppfølging. Vi sletter Nav-identen fra
                      tilbakemeldingen er behandlet eller innen 2 måneder.
                    </BodyShort>
                  )}
                  {status === 'feil' && (
                    <Alert variant='error' size='small'>
                      Kunne ikke sende. Prøv igjen.
                    </Alert>
                  )}
                  <div className='flex justify-end gap-2'>
                    <Button size='small' variant='tertiary' onClick={lukk}>
                      Avbryt
                    </Button>
                    <Button
                      size='small'
                      onClick={handleSend}
                      disabled={!tekst.trim() || sendMedIdent === null}
                      loading={status === 'sender'}
                    >
                      Send
                    </Button>
                  </div>
                </>
              )}
            </Popover.Content>
          </Popover>,
          document.body,
        )}
    </>
  );
};

export default GiTilbakemelding;
