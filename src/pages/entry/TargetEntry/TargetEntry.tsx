import React from 'react';
import { Grid } from '@mui/material';
import {
  FormProvider,
  Resolver,
  useForm,
  useFormContext,
  useFormState,
  useWatch
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import useAxiosAuthClient from '@services/axios/axiosAuthClient/axiosAuthClient.ts';
import AddButton from '@/components/button/Add/Add';
import CancelButton from '@/components/button/Cancel/Cancel';
import AlertDialog from '@/components/alerts/alertDialog/AlertDialog';
import { NOTIFICATION_DELAY_IN_SECONDS, PROPOSAL_TYPE } from '@/utils/constants';
import { generateTargetId, leadZero } from '@/utils/helpers';
import { useNotify } from '@/utils/notify/useNotify';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { linkTarget } from '@/utils/autoLinking/AutoLinking';
import { useOSDAccessors } from '@/utils/osd/useOSDAccessors/useOSDAccessors';
import { ProposalType } from '@/models/proposals/proposal';
import {
  getUniqueTargetSchema,
  newTarget,
  REFERENCE_COORDINATE_KIND,
  TargetInput
} from '@/models/proposals/targets';
import TargetView, { TargetsForm } from '@/pages/TargetPage/TargetView';

/** One target, whose name another of the proposal's targets can't have. */
export const getEntrySchema = (targets: TargetInput[]) =>
  z.object({ targets: z.array(getUniqueTargetSchema(targets)).length(1) });

// A new ICRS target, as the entry starts with
const emptyEntry = () => newTarget(generateTargetId(), REFERENCE_COORDINATE_KIND.ICRS);

interface TargetEntryProps {
  // The target to edit, in a dialog; leave out to add new targets
  target?: TargetInput;
  // Closes the edit dialog, after the edit or when it is cancelled
  onClose?: () => void;
}

/**
 * Adds targets to the proposal, or edits one of its targets in a dialog. The target is entered in
 * a small form of its own and is written to the proposal form only when it is valid and the user
 * adds or confirms it.
 */
export default function TargetEntry({ target = undefined, onClose = () => {} }: TargetEntryProps) {
  const { t } = useScopedTranslation();
  const { autoLink, osdCyclePolicy, osdLOW } = useOSDAccessors();
  const { axiosClient: authAxiosClient } = useAxiosAuthClient();
  const { notifySuccess } = useNotify();

  const form = useFormContext<ProposalType>();
  const targets = useWatch({ control: form.control, name: 'targets' });
  const proposalType = useWatch({ control: form.control, name: 'proposalType.type' });
  // Checks names against the proposal's current targets; only rebuild the schema when they change
  const resolver = React.useMemo(
    () => zodResolver(getEntrySchema(targets)) as Resolver<TargetsForm>,
    [targets]
  );
  const entryForm = useForm<TargetsForm>({
    mode: 'all',
    resolver,
    defaultValues: { targets: [target ?? emptyEntry()] }
  });
  const { isValid, isDirty } = useFormState({ control: entryForm.control });
  const entry = useWatch({ control: entryForm.control, name: 'targets.0' });
  const isEditing = target !== undefined;

  const clearEntry = () => entryForm.reset({ targets: [emptyEntry()] });

  const addTarget = entryForm.handleSubmit(async ({ targets: [parsed] }: TargetsForm) => {
    const coord = parsed.referenceCoordinate;
    const committed: TargetInput =
      coord.kind === REFERENCE_COORDINATE_KIND.ICRS
        ? {
            ...parsed,
            referenceCoordinate: {
              ...coord,
              raStr: leadZero(coord.raStr),
              decStr: leadZero(coord.decStr)
            }
          }
        : parsed;
    const current = form.getValues('targets') ?? [];

    if (isEditing) {
      form.setValue(
        'targets',
        current.map((rec) => (rec.id === committed.id ? committed : rec))
      );
      onClose();
      return;
    }

    if (autoLink) {
      await linkTarget(
        committed,
        form,
        authAxiosClient,
        osdLOW?.basicCapabilities?.minElevationDeg ?? null
      );
    } else {
      form.setValue('targets', [...current, committed]);
      notifySuccess(t('addTarget.success'), NOTIFICATION_DELAY_IN_SECONDS);
    }
    clearEntry();
  });

  const view = (
    <FormProvider {...entryForm}>
      <TargetView
        index={0}
        editing={isEditing}
        showFieldPattern={proposalType !== PROPOSAL_TYPE.SCIENCE_VERIFICATION}
      />
    </FormProvider>
  );

  if (isEditing) {
    return (
      <AlertDialog
        maxWidth="lg"
        open
        onClose={onClose}
        onDialogResponse={addTarget}
        disabled={!isValid}
        title="editTarget.label"
      >
        {view}
      </AlertDialog>
    );
  }

  const maxTargets = osdCyclePolicy?.maxTargets;
  const belowTargetLimit = maxTargets == null || targets.length < maxTargets;
  const isGalactic = entry.referenceCoordinate.kind === REFERENCE_COORDINATE_KIND.GALACTIC;

  return (
    <>
      {view}
      <Grid sx={{ pl: 10 }}>
        <Grid
          size={{ xs: 12 }}
          sx={{
            mb: 4,
            position: 'relative',
            display: 'flex',
            justifyContent: 'space-between',
            width: '90%'
          }}
        >
          {/* The schema covers what the entry needs; Galactic targets can't be added yet */}
          <AddButton
            action={addTarget}
            disabled={isGalactic || !isValid || !belowTargetLimit}
            primary
            title="addTarget.label"
            toolTip={isGalactic ? 'addTarget.galacticDisabled' : 'addTarget.toolTip'}
          />
          {isDirty ? (
            <CancelButton
              action={clearEntry}
              primary={false}
              ariaLabel="clearBtn.label"
              title="clearBtn.label"
              toolTip="addTarget.clearToolTip"
            />
          ) : null}
        </Grid>
      </Grid>
    </>
  );
}
