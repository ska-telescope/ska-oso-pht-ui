import Dialog from '@mui/material/Dialog';
import { Box, DialogActions, DialogContent, Grid, Typography } from '@mui/material';
import { AlertColorTypes } from '@ska-telescope/ska-gui-components';
import { useTheme } from '@mui/material/styles';
import { presentLatex } from '@utils/present/present';
import GetPresignedDownloadUrl from '@services/axios/get/getPresignedDownloadUrl/getPresignedDownloadUrl';
import CancelButton from '../../button/Cancel/Cancel';
import ConfirmButton from '../../button/Confirm/Confirm';
import { ProposalType } from '@/models/proposals/proposal';
import { OBSERVING_MODE_TRANSLATION_KEY } from '@/models/proposals/observations';
import {
  NOT_SPECIFIED,
  PAGE_CYCLE,
  PAGE_OBSERVATION,
  PAGE_TITLE_ADD,
  PROPOSAL_TYPE
} from '../../../utils/constants';
import DownloadButton from '../../button/Download/Download';
import Alert from '../../alerts/standardAlert/StandardAlert';
import DownloadIcon from '../../icon/downloadIcon/downloadIcon';
import GridMembers from '../../grid/members/GridMembers';
import skaoIcon from '../../../components/icon/skaoIcon/skaoIcon';
import GridObservationSummary from '../../../components/grid/observationSummary/GridObservationSummary';
import emptyCell from '../../../components/fields/emptyCell/emptyCell';
import useAxiosAuthClient from '@/services/axios/axiosAuthClient/axiosAuthClient';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import ObservingType from '@/components/display/observingType/observingType';

interface ProposalDisplayProps {
  proposal: ProposalType | null;
  open: boolean;
  onClose: Function;
  onConfirm?: Function;
  onConfirmLabel?: string;
}

const MODAL_WIDTH = '75%';
const GRID_HEIGHT = 300;
const TITLE_STYLE = 'h5';
const LABEL_WIDTH = 4;
const LABEL_STYLE = 'subtitle1';
const CONTENT_STYLE = 'subtitle2';
const BOLD_LABEL = true;
const BOLD_CONTENT = false;
// Download is currently switched off (see STAR-246)
const SHOW_DOWNLOAD_BUTTON = false;

export default function ProposalDisplay({
  proposal,
  open,
  onClose,
  onConfirm,
  onConfirmLabel = ''
}: ProposalDisplayProps) {
  const { t } = useScopedTranslation();
  const theme = useTheme();
  const { axiosClient: authClient } = useAxiosAuthClient();

  const getFont = (bold: boolean) => (bold ? 600 : 300);

  const handleConfirm = () => {
    onConfirm?.();
  };

  const handleCancel = () => {
    onClose();
  };

  const handleDownload = () => {
    /* See STAR-246 */
  };

  const downloadPdf = async (fileType: string) => {
    try {
      const selectedFile = `${proposal?.prslId}-` + fileType + t('fileType.pdf');
      const signedUrl = await GetPresignedDownloadUrl(authClient, selectedFile);
      window.open(signedUrl, '_blank');
    } catch {
      new Error(t('pdfDownload.error'));
    }
  };

  const proposalType = () => {
    const proposalType = proposal?.proposalType?.type;
    const proposalName = !proposalType ? NOT_SPECIFIED : t('proposalType.title.' + proposalType);
    return `${proposalName}`;
  };

  const proposalAttributes = () =>
    (proposal?.proposalType?.subTypes ?? []).map((subType) =>
      t('proposalAttribute.title.' + subType)
    );

  const scienceCategory = (): string => {
    const cat = proposal?.scienceCategory;
    if (cat === null || cat === undefined) return NOT_SPECIFIED;

    const prefix = 'scienceCategory';
    return t(`${prefix}.${cat}`);
  };

  const isScienceVerification = proposal?.proposalType?.type === PROPOSAL_TYPE.SCIENCE_VERIFICATION;

  const observationType = () => {
    const mode = proposal?.observations?.[0]?.observingMode;
    if (!mode) return NOT_SPECIFIED;
    return <ObservingType type={OBSERVING_MODE_TRANSLATION_KEY[mode]} />;
  };

  const title = (inLabel: string, inValue: string) => {
    return (
      <Box
        id={'title-box'}
        sx={{
          pl: 2,
          pr: 2,
          width: '100%',
          maxWidth: '100%',
          overflowWrap: 'break-word',
          wordBreak: 'break-word',
          boxSizing: 'border-box'
        }}
      >
        <Typography
          id="title"
          variant={TITLE_STYLE}
          style={{ fontWeight: getFont(BOLD_LABEL) }}
          sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5, width: '100%' }}
        >
          <Box component="span" sx={{ flexShrink: 0 }}>
            {inLabel}
          </Box>
          <Box
            component="span"
            data-testid="proposal-title-latex"
            sx={{
              minWidth: 0,
              flex: '1 1 auto',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {presentLatex(inValue)}
          </Box>
        </Typography>
      </Box>
    );
  };

  const showLaTex = (inValue: string) => {
    return (
      <Box
        id={'title-box'}
        sx={{
          pl: 2,
          pr: 2,
          width: '100%',
          maxWidth: '100%',
          overflowWrap: 'break-word',
          wordBreak: 'break-word',
          boxSizing: 'border-box'
        }}
      >
        <Typography id="title" variant={CONTENT_STYLE}>
          {presentLatex(inValue)}
        </Typography>
      </Box>
    );
  };

  const label = (inValue: string) => (
    <Typography variant={LABEL_STYLE} style={{ fontWeight: getFont(BOLD_LABEL) }}>
      {inValue}
    </Typography>
  );
  const content = (inValue: string | number) => (
    <Typography variant={CONTENT_STYLE} style={{ fontWeight: getFont(BOLD_CONTENT) }}>
      {inValue}
    </Typography>
  );

  const details = (inLabel: string, inValue: string | number) => {
    return (
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-around',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: LABEL_WIDTH + 1 }}>{label(inLabel)}</Grid>
        <Grid size={{ xs: 11 - LABEL_WIDTH }}>{content(inValue)}</Grid>
      </Grid>
    );
  };

  const element = (inValue: number | string, optional: boolean = false) =>
    inValue === NOT_SPECIFIED && !optional ? emptyCell() : content(inValue);

  const elementArray = (inArr: Array<number | string>, optional: boolean = false) => {
    return (
      <>
        {!optional && inArr?.length === 0 && emptyCell()}
        {inArr?.length > 0 && (
          <Grid
            container
            sx={{ flexDirection: 'column', justifyContent: 'space-between', alignItems: 'left' }}
          >
            {inArr.map((el) => (
              <Grid key={el} size={{ xs: 12 }}>
                {element(el)}
              </Grid>
            ))}
          </Grid>
        )}
      </>
    );
  };

  const entry = (
    inLabel: string,
    inValue: string | (string | number)[],
    optional: boolean = false
  ) => {
    return (
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-around',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: 7 }}>{label(inLabel)}</Grid>
        <Grid size={{ xs: 5 }}>
          {typeof inValue !== 'number' &&
            typeof inValue !== 'string' &&
            elementArray(inValue, optional)}
          {typeof inValue === 'number' ||
            (typeof inValue === 'string' && element(inValue, optional))}
        </Grid>
      </Grid>
    );
  };

  const entryObject = (inLabel: string, inValue: React.ReactNode) => {
    return (
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-around',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: 7 }}>{label(inLabel)}</Grid>
        <Grid size={{ xs: 5 }}>{inValue}</Grid>
      </Grid>
    );
  };

  const link = (inLabel: string, toolTip: string, onClick: Function, contents: any) => {
    return (
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-around',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: 7 }}>{label(inLabel)}</Grid>
        <Grid size={{ xs: 5 }}>
          {contents && <DownloadIcon toolTip={toolTip} onClick={onClick} />}
          {!contents && emptyCell()}
        </Grid>
      </Grid>
    );
  };

  const sectionTitle = () => (
    <Grid>
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-around',
          alignItems: 'center',
          minHeight: '0.5rem',
          backgroundColor: theme.palette.primary.main
        }}
      >
        <Grid>
          <Typography variant="button"> </Typography>
        </Grid>
      </Grid>
    </Grid>
  );

  const buttonsLeft = () => (
    <Grid
      container
      spacing={1}
      direction="row"
      sx={{
        alignItems: 'center',
        justifyContent: 'flex-end',
        pr: 2
      }}
    >
      <Grid>
        <CancelButton action={handleCancel} title="closeBtn.label" testId="cancelButtonTestId" />
      </Grid>
    </Grid>
  );

  const buttonsRight = () => (
    <Grid
      container
      spacing={1}
      direction="row"
      sx={{
        alignItems: 'center',
        justifyContent: 'flex-start',
        pr: 2
      }}
    >
      {onConfirmLabel && (
        <Grid>
          <ConfirmButton
            action={handleConfirm}
            testId="displayConfirmationButton"
            title={onConfirmLabel}
          />
        </Grid>
      )}
    </Grid>
  );

  const pageFooter = () => (
    <Grid
      container
      direction="row"
      sx={{
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%'
      }}
    >
      <Grid size={{ xs: 3 }}>
        <Grid
          container
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'flex-start'
          }}
        >
          <Grid>{buttonsLeft()}</Grid>
        </Grid>
      </Grid>
      <Grid>
        {SHOW_DOWNLOAD_BUTTON && (
          <DownloadButton action={handleDownload} disabled testId="downloadButtonTestId" />
        )}
      </Grid>
      <Grid size={{ xs: 3 }}>
        <Grid
          container
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'flex-end'
          }}
        >
          <Grid>{buttonsRight()}</Grid>
        </Grid>
      </Grid>
    </Grid>
  );

  const headerContent = () => (
    <Grid>
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: 2 }}>{skaoIcon({ useSymbol: false })}</Grid>
        <Grid size={{ xs: 6 }}>
          {title(t('page.' + PAGE_TITLE_ADD + '.title') + '  ', proposal?.title ?? '')}
        </Grid>
        <Grid size={{ xs: 4 }}>
          <Grid
            container
            sx={{ flexDirection: 'column', justifyContent: 'space-between', alignItems: 'right' }}
          >
            <Grid>{details(t('page.' + PAGE_CYCLE + '.short'), proposal?.cycle ?? '')}</Grid>
            <Grid>{details(t('proposalId.label'), proposal?.prslId ?? '')}</Grid>
          </Grid>
        </Grid>
      </Grid>
    </Grid>
  );

  const abstractContent = () => (
    <Grid>
      <Grid
        container
        sx={{ flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}
      >
        <Grid>{label(t('abstract.label'))}</Grid>
        <Grid>{proposal?.abstract?.length ? showLaTex(proposal?.abstract) : emptyCell()}</Grid>
      </Grid>
    </Grid>
  );

  const titleContent = () => (
    <Grid>
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: 6 }}>{entry(t('proposalType.label'), proposalType())}</Grid>
        {isScienceVerification && (
          <Grid size={{ xs: 6 }}>{entryObject(t('observationType.label'), observationType())}</Grid>
        )}
        {!isScienceVerification && (
          <>
            <Grid size={{ xs: 6 }}>{entry(t('scienceCategory.label'), scienceCategory())}</Grid>
            <Grid
              size={{ xs: 6 }}
              sx={{
                pt: 2
              }}
            >
              {entry(t('proposalAttribute.plural'), proposalAttributes(), true)}
            </Grid>
          </>
        )}
      </Grid>
    </Grid>
  );

  const observationsContentGrid = () => (
    <>
      <Grid>
        <Grid>{label(t('page.' + PAGE_OBSERVATION + '.title'))}</Grid>
      </Grid>
      <Grid>{proposal && <GridObservationSummary height={GRID_HEIGHT} proposal={proposal} />}</Grid>
    </>
  );

  const investigatorsContentGrid = () => (
    <>
      <Grid>
        <Grid>{label(t('members.label'))}</Grid>
      </Grid>
      <Grid>
        <GridMembers height={GRID_HEIGHT} rows={proposal?.investigators} />
      </Grid>
    </>
  );

  const justificationContent = () => (
    <Grid>
      <Grid
        container
        direction="row"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <Grid size={{ xs: 6 }}>
          {link(
            t('page.3.label'),
            t('pdfDownload.science.toolTip'),
            () => downloadPdf('science'),
            proposal?.sciencePDF
          )}
        </Grid>
        {!isScienceVerification && (
          <Grid size={{ xs: 6 }}>
            {link(
              t('page.6.label'),
              t('pdfDownload.technical.toolTip'),
              () => downloadPdf('technical'),
              proposal?.technicalPDF
            )}
          </Grid>
        )}
      </Grid>
    </Grid>
  );

  return (
    <Dialog
      open={open}
      onClose={handleCancel}
      aria-labelledby="alert-dialog-title"
      aria-describedby="alert-dialog-description"
      id="alert-dialog-proposal-change"
      slotProps={{
        paper: {
          style: {
            minWidth: MODAL_WIDTH,
            maxWidth: MODAL_WIDTH
          }
        }
      }}
    >
      {proposal === null && (
        <Alert
          color={AlertColorTypes.Warning}
          text={t('displayProposal.warning')}
          testId="helpPanelId"
        />
      )}
      {proposal !== null && (
        <DialogContent>
          <Grid
            container
            sx={{
              flexDirection: 'column',
              p: 2,
              alignItems: 'space-evenly',
              justifyContent: 'space-around'
            }}
          >
            {headerContent()}
            {sectionTitle()}
            {abstractContent()}
            {sectionTitle()}
            {titleContent()}
            {sectionTitle()}
            {justificationContent()}
            {sectionTitle()}
            {observationsContentGrid()}
            {sectionTitle()}
            {investigatorsContentGrid()}
          </Grid>
        </DialogContent>
      )}
      {proposal !== null && <DialogActions sx={{ padding: 5 }}>{pageFooter()}</DialogActions>}
    </Dialog>
  );
}
