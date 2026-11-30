import { Typography } from '@mui/material';
import { storageObject } from '@utils/storage/store';
import { Proposal } from '@utils/types/proposal.tsx';
import { presentDate, presentTime } from '@/utils/present/present';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { useLastSaved } from '@/services/proposalWriter/ProposalWriterContext';

/** When the proposal was last saved: the time for a save today, else the date and time. */
export default function LastSaved() {
  const { t } = useScopedTranslation();
  const { application } = storageObject.useStore();
  const { lastSavedOn } = useLastSaved();
  const savedOn = lastSavedOn(application.content2 as Proposal);

  // Nothing to show for a missing or unreadable time
  const time = savedOn ? presentTime(savedOn) : '';
  if (!savedOn || !time) {
    return null;
  }
  const date = presentDate(savedOn);
  const value = date === presentDate(new Date().toISOString()) ? time : `${date} ${time}`;

  return (
    <Typography component="span" variant="inherit" data-testid="lastSaved">
      ({t('saveBtn.lastSaved', { value })})
    </Typography>
  );
}
