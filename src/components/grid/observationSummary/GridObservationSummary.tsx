import React from 'react';
import { Box, Grid, Typography } from '@mui/material';
import { AlertColorTypes, DataGrid } from '@ska-telescope/ska-gui-components';
import { isLoggedIn } from '@ska-telescope/ska-login-page';
import {
  NOT_SPECIFIED,
  PST_MODES,
  SENSITIVITY_STATE,
  type FrequencyUnit
} from '@utils/constants.ts';
import { convertFrequency } from '@utils/helpers';
import { presentUnits, presentValue } from '@utils/present/present';
import Alert from '../../alerts/standardAlert/StandardAlert';
import type { ProposalType } from '@/models/proposals/proposal';
import {
  INTEGRATION_TIME_UNIT_HOURS,
  OBSERVING_MODE,
  OBSERVING_MODE_TRANSLATION_KEY,
  type ObservationInput
} from '@/models/proposals/observations';
import emptyCell from '../../../components/fields/emptyCell/emptyCell';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import ObservingType from '@/components/display/observingType/observingType';

interface GridObservationSummaryProps {
  height?: number;
  proposal: ProposalType | null;
  rowClick?: Function;
  // Only one observation is possible, so its ID, paging and sorting add nothing
  isScienceVerification?: boolean;
}

const NO_VALUE = '-';
const DP_IMAGES = 1;
const DP_VISIBILITIES = 2;

export default function GridObservationSummary({
  height = 171,
  proposal,
  rowClick,
  isScienceVerification = false
}: GridObservationSummaryProps) {
  const loggedIn = isLoggedIn();
  const { t } = useScopedTranslation();

  const headerDisplay = (inValue: string, inValue2?: string) => (
    <Typography variant="subtitle1" style={{ fontWeight: 600 }}>
      {t(inValue)}
      {inValue2 ? '/' + t(inValue2) : ''}
    </Typography>
  );

  const display = (
    inValue:
      | string
      | number
      | boolean
      | React.ReactElement<any, string | React.JSXElementConstructor<any>>
      | Iterable<React.ReactNode>
      | null
      | undefined
  ) => (
    <Box
      sx={{
        pt: 1
      }}
    >
      {inValue}
    </Box>
  );

  const element = (inValue: number | string) =>
    inValue === NOT_SPECIFIED ? emptyCell() : display(inValue);

  const elementArray = (inArr: Array<string>) => {
    return (
      <>
        {!inArr || (inArr?.length === 0 && emptyCell())}
        {inArr && inArr?.length > 0 && (
          <Grid
            container
            sx={{ flexDirection: 'column', justifyContent: 'space-between', alignItems: 'left' }}
          >
            {inArr.map((el) => {
              return (
                <Grid key={el} size={{ xs: 12 }}>
                  {element(el)}
                </Grid>
              );
            })}
          </Grid>
        )}
      </>
    );
  };

  const integrationTimeHours = (rec: ObservationInput) =>
    rec.integrationTime.value == null || rec.integrationTime.unit == null
      ? null
      : rec.integrationTime.value * INTEGRATION_TIME_UNIT_HOURS[rec.integrationTime.unit];

  const integrationTime = (rec: ObservationInput) => {
    const hours = integrationTimeHours(rec);
    return hours == null ? NO_VALUE : `${hours} h`;
  };

  const valueWithUnits = (value?: string | number | null, units?: string | null) =>
    value == null ? NO_VALUE : `${presentValue(value)} ${units ? presentUnits(units) : ''}`.trim();

  const centralFrequency = (rec: ObservationInput) => {
    const { value, unit } = rec.centralFrequency;
    if (value == null) return NO_VALUE;
    return `${value} ${unit ? presentUnits(unit) : ''}`.trim();
  };

  const frequencyHz = ({ value, unit }: { value: number | null; unit: FrequencyUnit | null }) =>
    value != null && unit != null ? convertFrequency(value, unit) : value;

  const getSensitivities = (rec: ObservationInput): string[] => {
    if (rec.observingMode === OBSERVING_MODE.PST) return [];
    const parts: Array<'continuum' | 'spectral'> =
      rec.observingMode === OBSERVING_MODE.CONTINUUM
        ? ['continuum']
        : rec.observingMode === OBSERVING_MODE.CONTINUUM_SPECTRAL
          ? ['continuum', 'spectral']
          : ['spectral'];
    return (proposal?.targetObservation ?? []).flatMap((link) => {
      const results = link.observationId === rec.id ? link.sensitivity : undefined;
      if (results?.state !== SENSITIVITY_STATE.DONE) return [];
      const targetName = proposal?.targets?.find((target) => target.id === link.targetId)?.name;
      return parts.flatMap((part) => {
        const values = results[part];
        if (!values) return [];
        const label = t(`observationType.${part}`);
        return [
          `${targetName || link.targetId}: ${label}: ${valueWithUnits(values.weightedSensitivity.value, values.weightedSensitivity.unit)}`
        ];
      });
    });
  };

  const getObservationTargets = (rec: { id: string }) => {
    const array =
      proposal &&
      proposal.targetObservation &&
      proposal.targetObservation.filter((e) => e.observationId === rec.id);
    if (!array || array?.length === 0) {
      return [];
    } else {
      const output: string[] = [];
      array.forEach((el) => {
        const target = proposal.targets?.find((e) => e.id === el.targetId);
        output.push(target?.name ?? '');
      });
      return output;
    }
  };

  const getDataProducts = (rec: ObservationInput): string[] => {
    if (rec.observingMode === OBSERVING_MODE.PST) {
      const mode = PST_MODES.find((entry) => entry.mapping === rec.pstMode);
      return mode ? [t('pstMode.options.' + mode.value)] : [NO_VALUE];
    }
    return [
      t('observatoryDataProduct.options.' + DP_IMAGES),
      t('observatoryDataProduct.options.' + DP_VISIBILITIES)
    ];
  };

  const colObservationId = {
    field: 'id',
    renderHeader: () => headerDisplay('observations.id'),
    disableClickEventBubbling: true,
    renderCell: (e: { row: { id: string | number } }) => element(e.row.id)
  };

  const colElevation = {
    field: 'elevation',
    renderHeader: () => headerDisplay('page.4.label'),
    flex: 0.75,
    disableClickEventBubbling: true,
    renderCell: (e: { row: ObservationInput }) => elementArray(getObservationTargets(e.row))
  };

  const colObservingType = {
    field: 'type',
    renderHeader: () => headerDisplay('observationType.short'),
    flex: 1,
    disableClickEventBubbling: true,
    renderCell: (e: { row: ObservationInput }) => (
      <ObservingType type={OBSERVING_MODE_TRANSLATION_KEY[e.row.observingMode]} />
    )
  };

  const colCentralFrequency = {
    field: 'centralFrequency',
    type: 'number',
    renderHeader: () => headerDisplay('centralFrequency.label'),
    flex: 1,
    disableClickEventBubbling: true,
    valueGetter: (_value: unknown, row: ObservationInput) => frequencyHz(row.centralFrequency),
    renderCell: (e: { row: ObservationInput }) => element(centralFrequency(e.row))
  };

  const colBandwidth = {
    field: 'bandwidth',
    type: 'number',
    renderHeader: () => headerDisplay('bandwidth.label'),
    flex: 1,
    disableClickEventBubbling: true,
    valueGetter: (_value: unknown, row: ObservationInput) => frequencyHz(row.bandwidth),
    renderCell: (e: { row: ObservationInput }) =>
      element(valueWithUnits(e.row.bandwidth.value, e.row.bandwidth.unit))
  };

  const colIntegrationTime = {
    field: 'integrationTime',
    type: 'number',
    renderHeader: () => headerDisplay('sensitivityCalculatorResults.integrationTime'),
    flex: 1,
    disableClickEventBubbling: true,
    valueGetter: (_value: unknown, row: ObservationInput) => integrationTimeHours(row),
    renderCell: (e: { row: ObservationInput }) => element(integrationTime(e.row))
  };

  const colSensitivity = {
    field: 'sensitivity',
    renderHeader: () => headerDisplay('sensitivityCalculatorResults.sensitivity'),
    flex: 1.5,
    disableClickEventBubbling: true,
    renderCell: (e: { row: ObservationInput }) => {
      const sensitivities = getSensitivities(e.row);
      return sensitivities.length ? elementArray(sensitivities) : element(NO_VALUE);
    }
  };

  const colDataProducts = {
    field: 'dataProducts',
    renderHeader: () => headerDisplay('page.7.plural'),
    flex: 1.5,
    disableClickEventBubbling: true,
    renderCell: (e: { row: ObservationInput }) => elementArray(getDataProducts(e.row))
  };

  const basicColumns = [
    ...(isScienceVerification ? [] : [colObservationId]),
    colElevation,
    colObservingType,
    colCentralFrequency,
    colBandwidth,
    colIntegrationTime,
    colSensitivity,
    colDataProducts
  ];

  const getColumns = () =>
    basicColumns.map((col) =>
      isScienceVerification ? { ...col, sortable: false, disableColumnMenu: true } : col
    );

  return (
    <>
      {proposal && proposal.observations && proposal?.observations?.length > 0 && (
        <DataGrid
          rows={proposal.observations}
          columns={getColumns()}
          getRowHeight={() => 'auto'}
          height={height}
          hideFooter={isScienceVerification}
          onRowClick={rowClick}
          testId="investigatorsTableId"
        />
      )}
      {(!proposal?.observations || proposal.observations.length === 0) && (
        <Alert
          color={AlertColorTypes.Error}
          text={loggedIn ? t('error.noObservations') : t('error.noObservationsLoggedOut')}
          testId="noObservationsNotification"
        />
      )}
    </>
  );
}
