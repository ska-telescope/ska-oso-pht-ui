import { describe, expect, test } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import SensCalcModalMultiple, { SensCalcRow } from './SensCalcModalMultiple';
import { SENSITIVITY_STATE } from '@/utils/constants';
import type { SensitivityValues } from '@/models/proposals/targetObservation';
import {
  newSvObservation,
  OBSERVING_MODE,
  type ObservationInput,
  type ObservingMode
} from '@/models/proposals/observations';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';

const values = (weighted: number): SensitivityValues => ({
  weightedSensitivity: { value: weighted, unit: 'Jy' },
  totalSensitivity: { value: 3, unit: 'Jy' },
  confusionNoise: { value: 2, unit: 'Jy' },
  surfaceBrightnessSensitivity: { value: 4, unit: 'K' },
  synthesizedBeamSize: { value: '1.00 x 2.00', unit: 'arcsec²' }
});

const CONTINUUM_ROWS: SensCalcRow[] = [
  {
    id: 't1',
    title: 'M1',
    sensitivity: { state: SENSITIVITY_STATE.DONE, continuum: values(1), spectral: values(5) }
  }
];

// The calculator gives only the weighted sensitivity for a custom subarray or a non-Gaussian beam
const weightedOnly = (weighted: number): SensitivityValues => ({
  weightedSensitivity: { value: weighted, unit: 'Jy' }
});
const WEIGHTED_ONLY_ROWS: SensCalcRow[] = [
  {
    id: 't1',
    title: 'M1',
    sensitivity: {
      state: SENSITIVITY_STATE.DONE,
      continuum: weightedOnly(1),
      spectral: weightedOnly(5)
    }
  }
];

const ZOOM_ROWS: SensCalcRow[] = [
  { id: 't1', title: 'M1', sensitivity: { state: SENSITIVITY_STATE.DONE, spectral: values(5) } }
];

const observation = (mode: ObservingMode): ObservationInput => ({
  ...newSvObservation(mode, 15),
  id: 'obs1',
  integrationTime: { value: 1.5, unit: 'h' }
});

const renderModal = (data: SensCalcRow[], mode: ObservingMode, { isCustom = false } = {}) =>
  render(
    <StoreProvider>
      <ThemeA11yProvider>
        <SensCalcModalMultiple
          open={true}
          onClose={vi.fn()}
          data={data}
          observation={observation(mode)}
          level={0}
          levelError={''}
          isCustom={isCustom}
        />
      </ThemeA11yProvider>
    </StoreProvider>
  );

const column = (name: string) =>
  screen.queryByRole('columnheader', { name: `sensitivityCalculatorResults.${name}` });

// A result is read the way the user reads it: in the data row, under the column of its name
const result = (name: string) => {
  const colIndex = column(name)?.getAttribute('aria-colindex');
  const row = screen.getAllByRole('row')[1];
  return within(row)
    .getAllByRole('gridcell')
    .find((cell) => cell.getAttribute('aria-colindex') === colIndex);
};

describe('<SensCalcModalMultiple />', () => {
  test('shows the continuum and spectral results of a continuum observation', async () => {
    renderModal(CONTINUUM_ROWS, OBSERVING_MODE.CONTINUUM);

    await waitFor(() => {
      expect(screen.getByText('M1')).toBeInTheDocument();
      expect(result('continuumSensitivityWeighted')).toHaveTextContent('1.00 Jy');
      expect(result('continuumSynthBeamSize')).toHaveTextContent('1.00 x 2.00');
      expect(result('spectralSensitivityWeighted')).toHaveTextContent('5.00 Jy');
      expect(result('integrationTime')).toHaveTextContent('1.5');
    });
  });

  test('shows only the spectral results of a zoom observation', async () => {
    renderModal(ZOOM_ROWS, OBSERVING_MODE.SPECTRAL);

    await waitFor(() => {
      expect(result('spectralSensitivityWeighted')).toHaveTextContent('5.00 Jy');
    });
    expect(column('continuumSensitivityWeighted')).not.toBeInTheDocument();
  });

  test('shows only the continuum results of the combined mode', async () => {
    renderModal(CONTINUUM_ROWS, OBSERVING_MODE.CONTINUUM_SPECTRAL);

    await waitFor(() => {
      expect(result('continuumSensitivityWeighted')).toHaveTextContent('1.00 Jy');
    });
    expect(column('spectralSensitivityWeighted')).not.toBeInTheDocument();
  });

  test('shows the custom subarray message for the results the calculator did not give', async () => {
    renderModal(WEIGHTED_ONLY_ROWS, OBSERVING_MODE.CONTINUUM, { isCustom: true });

    await waitFor(() => {
      expect(result('continuumConfusionNoise')).toHaveTextContent(
        'sensitivityCalculatorResults.customArray'
      );
      expect(result('continuumSensitivityWeighted')).toHaveTextContent('1.00 Jy');
    });
  });

  test('shows the non-Gaussian message for the results the calculator did not give', async () => {
    renderModal(WEIGHTED_ONLY_ROWS, OBSERVING_MODE.CONTINUUM);

    await waitFor(() => {
      expect(result('spectralTotalSensitivity')).toHaveTextContent(
        'sensitivityCalculatorResults.nonGaussian'
      );
      expect(result('integrationTime')).toHaveTextContent('1.5');
    });
  });

  test('shows no result columns when no link has results', async () => {
    renderModal(
      [{ id: 't1', title: 'M1', sensitivity: { state: SENSITIVITY_STATE.FAILED, error: 'bad' } }],
      OBSERVING_MODE.CONTINUUM
    );

    await waitFor(() => {
      expect(screen.getByText('M1')).toBeInTheDocument();
    });
    expect(column('continuumSensitivityWeighted')).not.toBeInTheDocument();
  });
});
