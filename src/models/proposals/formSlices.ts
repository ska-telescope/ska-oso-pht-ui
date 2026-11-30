import TargetObservation from '@utils/types/targetObservation';
import { CalibrationStrategy } from '@utils/types/calibrationStrategy';
import type { ProposalFormAccess } from './proposal';

// The form's links and calibration, read as the legacy types the pages still work with.
// The casts go once the pages use the slice types directly.

type FormReader = Pick<ProposalFormAccess, 'getValues'>;

export const getFormLinks = (form: FormReader) =>
  (form.getValues('targetObservation') ?? []) as TargetObservation[];

export const getFormCalibration = (form: FormReader) =>
  (form.getValues('calibrationStrategy') ?? []) as CalibrationStrategy[];
