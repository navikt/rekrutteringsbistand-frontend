import { RekrutteringstreffFormValues } from '@/app/rekrutteringstreff/[rekrutteringstreffId]/rediger/_ui/forms/RekrutteringstreffForm';
import SynligISøkInfo from '@/app/rekrutteringstreff/_ui/SynligISøkInfo';
import { Heading, Switch } from '@navikt/ds-react';
import { Controller, useFormContext } from 'react-hook-form';

const SynligISøkForm = () => {
  const { control } = useFormContext<RekrutteringstreffFormValues>();
  return (
    <>
      <Heading level='2' size='medium'>
        Synlig i søk?
      </Heading>
      <SynligISøkInfo />

      <Controller
        control={control}
        name='synligISøk'
        render={({ field }) => (
          <Switch
            checked={field.value ?? false}
            position={'right'}
            onChange={(e) => field.onChange(e.target.checked)}
            className={'w-fit'}
          >
            Vis i søk
          </Switch>
        )}
      />
    </>
  );
};

export default SynligISøkForm;
