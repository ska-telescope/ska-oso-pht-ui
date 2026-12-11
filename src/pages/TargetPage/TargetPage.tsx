import React from 'react';
import { useTheme } from '@mui/material/styles';
import { Grid, Typography, Card, CardContent, CardActionArea, Tooltip } from '@mui/material';
import { storageObject } from '@utils/storage/store';
import { useOSDAccessors } from '@utils/osd/useOSDAccessors/useOSDAccessors.tsx';
import Shell from '../../components/layout/Shell/Shell';
import { useFormContext, useWatch } from 'react-hook-form';
import { ProposalType } from '@/models/proposals/proposal';
import { getSubmitPageStatuses } from '@/models/proposals/submit';
import {
  PAGE_TARGET,
  PAGE_OBSERVATION,
  TARGET_OPTION,
  PAGE_DATA_PRODUCTS,
  PAGE_LINKING,
  PAGE_CALIBRATION,
  PROPOSAL_TYPE
} from '../../utils/constants';
import TargetMosaicSection from './TargetMosaicSection/targetMosaicSection';
import TargetNoSpecificSection from './TargetNoSpecificSection/targetNoSpecificSection';
import TargetListSection from './TargetListSection/targetListSection';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';

const TITLE = ['', 'listOfTargets', 'targetMosaic', 'noSpecificTarget'];

export default function TargetPage() {
  const { t } = useScopedTranslation();
  const theme = useTheme();
  const { application, updateAppContent1 } = storageObject.useStore();
  const { osdLOW, osdMID } = useOSDAccessors();

  // How the targets are given. Only the list of targets is saved, so this is page state.
  const [targetOption, setTargetOption] = React.useState<number>(TARGET_OPTION.LIST_OF_TARGETS);

  const form = useFormContext<ProposalType>();
  const isSV =
    useWatch({ control: form.control, name: 'proposalType.type' }) ===
    PROPOSAL_TYPE.SCIENCE_VERIFICATION;
  useWatch({
    control: form.control,
    name: ['targets', 'targetObservation', 'observations', 'dataProducts', 'calibrationStrategy']
  });

  // Write submit status checks into the status store (to be deleted in future refactor). Adding a
  // target can autolink it and deleting one deletes its links and calibration, so the pages that
  // depend on the target get their statuses written too
  const statuses = getSubmitPageStatuses(form.getValues(), { low: osdLOW, mid: osdMID });
  React.useEffect(() => {
    const current = application.content1 as number[];
    if (!current || current.length <= PAGE_TARGET) {
      return;
    }
    const pageStatus: Record<number, number> = {
      [PAGE_TARGET]: statuses.target,
      [PAGE_OBSERVATION]: statuses.observation,
      [PAGE_DATA_PRODUCTS]: statuses.dataProducts,
      [PAGE_LINKING]: statuses.linking,
      [PAGE_CALIBRATION]: statuses.calibration
    };
    const next = current.map((value, i) => pageStatus[i] ?? value);
    if (next.every((value, i) => value === current[i])) {
      return;
    }
    updateAppContent1(next);
  }, [
    statuses.target,
    statuses.observation,
    statuses.dataProducts,
    statuses.linking,
    statuses.calibration,
    application.content1,
    updateAppContent1
  ]);

  const handleClick = (index: number) => {
    setTargetOption(index);
  };

  const setCardBG = (isSelected: boolean) =>
    isSelected ? theme.palette.secondary.main : theme.palette.primary.main;
  const setCardFG = (isSelected: boolean) =>
    isSelected ? theme.palette.secondary.contrastText : theme.palette.primary.contrastText;

  function targetCard(occ: number) {
    return (
      <Grid>
        <Card
          style={{
            color: setCardFG(occ === targetOption),
            backgroundColor: setCardBG(occ === targetOption)
          }}
        >
          <CardActionArea onClick={() => handleClick(occ)}>
            <CardContent>
              <Tooltip title={t(`${TITLE[occ]}.toolTip`)} arrow>
                <Typography variant="h6" component="div" id={TITLE[occ]}>
                  {t(`${TITLE[occ]}.label`)}
                </Typography>
              </Tooltip>
            </CardContent>
          </CardActionArea>
        </Card>
      </Grid>
    );
  }

  const cardOptions = () => {
    return !isSV ? (
      <Grid
        container
        direction="row"
        spacing={2}
        sx={{
          justifyContent: 'space-evenly'
        }}
      >
        {targetCard(TARGET_OPTION.LIST_OF_TARGETS)}
        {targetCard(TARGET_OPTION.TARGET_MOSAIC)}
        {targetCard(TARGET_OPTION.NO_SPECIFIC_TARGET)}
      </Grid>
    ) : (
      <></>
    );
  };

  return (
    <Shell page={PAGE_TARGET}>
      {cardOptions()}
      <Grid
        container
        sx={{
          flexDirection: 'column',
          mt: 1,
          pl: 3,
          pr: 3,
          pb: 18,
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        {targetOption === 1 && <TargetListSection />}
        {targetOption === 2 && <TargetMosaicSection />}
        {targetOption === 3 && <TargetNoSpecificSection />}
      </Grid>
    </Shell>
  );
}
