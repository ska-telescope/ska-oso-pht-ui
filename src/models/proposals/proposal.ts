import { z } from 'zod';
import type { Resolver, UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { getTitleSchema } from './title';
import { getTargetsSchema } from './targets';
import { getTargetObservationSchema } from './targetObservation';
import { getCalibrationStrategySchema } from './calibrationStrategy';
import { getDocumentRefSchema } from './documents';
import { getDataProductsSchema } from './dataProducts';
import { getObservationsSchema, ObservationOsd } from './observations';
import { required } from './required';
import { PROPOSAL_SUBTYPE, PROPOSAL_TYPE } from '@/utils/constants';
import phtTranslations from '@/locales/en/pht.json';
import { getDetailsSchema } from './details';
import { getTeamSchema } from './team';

export function getProposalTypeSchema() {
  return z.enum(PROPOSAL_TYPE);
}

export function getProposalSubTypesSchema() {
  return z.array(z.enum(PROPOSAL_SUBTYPE));
}

/** The proposal's rules. The observations' rules that need the OSD are checked only with it. */
export function getProposalSchema(osd: ObservationOsd = {}) {
  return z.object({
    prslId: z.string(),
    cycle: z.string(),
    title: getTitleSchema(),
    // The type and the sub-types that go with it, as the PDM's proposal_type holds them
    proposalType: z.object({
      type: required(z.enum(PROPOSAL_TYPE, { error: phtTranslations.proposalType.help })),
      subTypes: getProposalSubTypesSchema()
    }),
    abstract: getDetailsSchema().shape.abstract,
    scienceCategory: getDetailsSchema().shape.scienceCategory,
    // Without the subgroup's own default: the form's defaults are in getProposalFormDefaults, and
    // the form is typed as the schema's input, where a defaulted field would be optional
    investigators: getTeamSchema().shape.investigators.unwrap(),
    targets: getTargetsSchema(),
    targetObservation: getTargetObservationSchema(),
    calibrationStrategy: getCalibrationStrategySchema(),
    sciencePDF: getDocumentRefSchema(),
    technicalPDF: getDocumentRefSchema(),
    dataProducts: getDataProductsSchema(),
    observations: getObservationsSchema(osd)
  });
}

// The form holds the schema's input, which can be invalid, such as a data product without a unit.
// TODO rename to ProposalFormInput, as in the docs, once the open MRs that use this name merge
export type ProposalType = z.input<ReturnType<typeof getProposalSchema>>;

/**
 * Check that Proposal saved in the local storage still matches the current form shape
 */
export function fitsProposalForm(values: unknown): boolean {
  try {
    const result = getProposalSchema().safeParse(values);
    // Only check for form-shape related errors
    return (
      result.success ||
      !result.error.issues.some(
        (issue) =>
          issue.code === 'invalid_union' ||
          ((issue.code === 'invalid_type' || issue.code === 'invalid_value') &&
            (issue.path.length === 0 || valueAt(values, issue.path) !== null))
      )
    );
  } catch {
    return false;
  }
}

const valueAt = (values: unknown, path: PropertyKey[]): unknown =>
  path.reduce<unknown>(
    (value, key) => (value as Record<PropertyKey, unknown> | undefined)?.[key],
    values
  );

/**
 * The form's resolver. The form is typed as the schema's input, and its handleSubmit output is not
 * used, so the resolver is cast to the input once here.
 */
export const getProposalResolver = (osd: ObservationOsd = {}): Resolver<ProposalType> =>
  zodResolver(getProposalSchema(osd)) as unknown as Resolver<ProposalType>;

/** What helpers outside React need from the global form to read and write its slices. */
export type ProposalFormAccess = Pick<UseFormReturn<ProposalType>, 'getValues' | 'setValue'>;
