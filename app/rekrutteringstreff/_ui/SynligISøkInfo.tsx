import { EyeIcon, LinkIcon, PencilIcon } from '@navikt/aksel-icons';
import { List } from '@navikt/ds-react';

const SynligISøkInfo = () => (
  <List as='ul'>
    <List.Item icon={<EyeIcon aria-hidden />}>
      Velg om WorkOp-en skal vises i søk for andre Nav-ansatte.
    </List.Item>
    <List.Item icon={<PencilIcon aria-hidden />}>
      Du kan når som helst endre denne innstillingen.
    </List.Item>
    <List.Item icon={<LinkIcon aria-hidden />}>
      Ansatte du sender delingslenke til vil fortsatt få tilgang via lenken,
      selv om WorkOp-en ikke vises i søk.
    </List.Item>
  </List>
);

export default SynligISøkInfo;
