import { describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import GridObservationSummary from './GridObservationSummary';
import { PstMode } from '@/generated/models';
import {
  newSvObservation,
  OBSERVING_MODE,
  type ObservationInput,
  type ObservingMode
} from '@/models/proposals/observations';
import type { ProposalType } from '@/models/proposals/proposal';
import { getProposalFormDefaults } from '@/models/proposals/useProposalForm';
import type { Sensitivity } from '@/models/proposals/targetObservation';
import { SENSITIVITY_STATE, VELOCITY_DEFINITION } from '@/utils/constants';

vi.mock('@/services/i18n/useScopedTranslation', () => ({
  useScopedTranslation: () => ({ t: (key: string) => key })
}));

const observation = (id: string, mode: ObservingMode = OBSERVING_MODE.CONTINUUM) => ({
  ...newSvObservation(mode, 15),
  id
});
const target = (id: string, name: string) => ({
  id,
  name,
  kind: 1,
  velocityDefinition: VELOCITY_DEFINITION.RADIO
});
const proposal = (observations: ObservationInput[]): ProposalType => ({
  ...getProposalFormDefaults(),
  observations
});
const wrapper = (component: React.ReactElement) =>
  render(<StoreProvider>{component}</StoreProvider>);
const cell = (container: HTMLElement, id: string, field: string) =>
  container.querySelector(`[role="row"][data-id="${id}"] [data-field="${field}"]`);
const sortedIds = (container: HTMLElement, field: string) => {
  const header = container.querySelector(`[role="columnheader"][data-field="${field}"]`);
  expect(header).toBeInTheDocument();
  fireEvent.click(header!);
  return Array.from(container.querySelectorAll('[role="row"][data-id]')).map((row) =>
    row.getAttribute('data-id')
  );
};

describe('<GridObservationSummary />', () => {
  test('renders observations and linked targets from the form', () => {
    const obs = observation('obs');
    const { container } = wrapper(
      <GridObservationSummary
        proposal={{
          ...proposal([obs]),
          targets: [target('T1', 'Target 1')],
          targetObservation: [{ targetId: 'T1', observationId: obs.id, dataProductsSDPId: 'DP1' }]
        }}
      />
    );
    expect(cell(container, 'obs', 'elevation')).toHaveTextContent('Target 1');
    expect(cell(container, 'obs', 'type')).toHaveTextContent('observationType.continuum');
  });

  test.each([null, proposal([])])('shows an alert when there are no observations', (value) => {
    wrapper(<GridObservationSummary proposal={value} />);
    expect(screen.getByTestId('noObservationsNotification')).toBeInTheDocument();
  });
});

test('displays and sorts integration times in hours', () => {
  const { container } = wrapper(
    <GridObservationSummary
      proposal={proposal([
        { ...observation('two-hours'), integrationTime: { value: 2, unit: 'h' } },
        { ...observation('thirty-minutes'), integrationTime: { value: 30, unit: 'min' } },
        { ...observation('missing'), integrationTime: { value: null, unit: 'h' } },
        { ...observation('no-unit'), integrationTime: { value: 4, unit: null } }
      ])}
    />
  );
  expect(cell(container, 'thirty-minutes', 'integrationTime')).toHaveTextContent('0.5 h');
  expect(cell(container, 'missing', 'integrationTime')).toHaveTextContent('-');
  expect(cell(container, 'no-unit', 'integrationTime')).toHaveTextContent('-');
  const ids = sortedIds(container, 'integrationTime');
  expect(ids.slice(-2)).toEqual(['thirty-minutes', 'two-hours']);
});

const continuum = { weightedSensitivity: { value: 12, unit: 'Jy' } };
const spectral = { weightedSensitivity: { value: 34, unit: 'Jy' } };

const renderSensitivity = (
  mode: ObservingMode,
  sensitivity: Sensitivity,
  observationId = 'summary-obs'
) =>
  wrapper(
    <GridObservationSummary
      proposal={{
        ...proposal([observation('summary-obs', mode)]),
        targets: [target('t1', 'Target One')],
        targetObservation: [{ targetId: 't1', observationId, dataProductsSDPId: '', sensitivity }]
      }}
    />
  );

test.each([
  [OBSERVING_MODE.CONTINUUM, true, false],
  [OBSERVING_MODE.CONTINUUM_SPECTRAL, true, true],
  [OBSERVING_MODE.SPECTRAL, false, true],
  [OBSERVING_MODE.PST, false, false]
])('displays the applicable sensitivity parts for %s', (mode, hasContinuum, hasSpectral) => {
  renderSensitivity(mode, { state: SENSITIVITY_STATE.DONE, continuum, spectral });
  expect(screen.queryByText('Target One: observationType.continuum: 12.00 Jy') !== null).toBe(
    hasContinuum
  );
  expect(screen.queryByText('Target One: observationType.spectral: 34.00 Jy') !== null).toBe(
    hasSpectral
  );
});

test('displays available sensitivity parts when continuum is missing', () => {
  renderSensitivity(OBSERVING_MODE.CONTINUUM_SPECTRAL, {
    state: SENSITIVITY_STATE.DONE,
    spectral
  });
  expect(screen.queryByText(/observationType.continuum: 12/)).not.toBeInTheDocument();
  expect(screen.getByText('Target One: observationType.spectral: 34.00 Jy')).toBeInTheDocument();
});

test.each([
  { state: SENSITIVITY_STATE.CALCULATING },
  { state: SENSITIVITY_STATE.FAILED, error: 'Failed' }
] satisfies Sensitivity[])('shows a dash for $state sensitivity', (sensitivity) => {
  const { container } = renderSensitivity(OBSERVING_MODE.CONTINUUM_SPECTRAL, sensitivity);
  expect(cell(container, 'summary-obs', 'sensitivity')).toHaveTextContent('-');
});

test('updates the sensitivity when the form results change', () => {
  const initial: ProposalType = {
    ...proposal([observation('obs')]),
    targets: [target('t1', 'Target One')],
    targetObservation: [
      {
        targetId: 't1',
        observationId: 'obs',
        dataProductsSDPId: '',
        sensitivity: { state: SENSITIVITY_STATE.CALCULATING }
      }
    ]
  };
  const { container, rerender } = wrapper(<GridObservationSummary proposal={initial} />);
  expect(cell(container, 'obs', 'sensitivity')).toHaveTextContent('-');
  rerender(
    <StoreProvider>
      <GridObservationSummary
        proposal={{
          ...initial,
          targetObservation: [
            {
              ...initial.targetObservation[0],
              sensitivity: { state: SENSITIVITY_STATE.DONE, continuum, spectral }
            }
          ]
        }}
      />
    </StoreProvider>
  );
  expect(cell(container, 'obs', 'sensitivity')).toHaveTextContent(
    'Target One: observationType.continuum: 12.00 Jy'
  );
});

test('ignores sensitivity results linked to another observation', () => {
  const { container } = renderSensitivity(
    OBSERVING_MODE.CONTINUUM_SPECTRAL,
    { state: SENSITIVITY_STATE.DONE, continuum, spectral },
    'other-obs'
  );
  expect(cell(container, 'summary-obs', 'sensitivity')).toHaveTextContent('-');
});

test('identifies completed sensitivities by linked target, falling back to target ID', () => {
  const { container } = wrapper(
    <GridObservationSummary
      proposal={{
        ...proposal([observation('obs', OBSERVING_MODE.CONTINUUM_SPECTRAL)]),
        targets: [target('a', 'Target A'), target('b', 'Target B')],
        targetObservation: [
          {
            targetId: 'a',
            observationId: 'obs',
            dataProductsSDPId: '',
            sensitivity: { state: SENSITIVITY_STATE.FAILED, error: 'Failed' }
          },
          {
            targetId: 'b',
            observationId: 'obs',
            dataProductsSDPId: '',
            sensitivity: { state: SENSITIVITY_STATE.DONE, spectral }
          },
          {
            targetId: 'missing-target',
            observationId: 'obs',
            dataProductsSDPId: '',
            sensitivity: { state: SENSITIVITY_STATE.DONE, continuum, spectral }
          }
        ]
      }}
    />
  );
  const sensitivityCell = cell(container, 'obs', 'sensitivity');
  expect(sensitivityCell).not.toHaveTextContent('Target A');
  expect(sensitivityCell).toHaveTextContent('Target B: observationType.spectral: 34.00 Jy');
  expect(sensitivityCell).toHaveTextContent('missing-target: observationType.continuum: 12.00 Jy');
  expect(sensitivityCell).toHaveTextContent('missing-target: observationType.spectral: 34.00 Jy');
});

test('displays full central frequency precision and sorts frequencies in Hz', () => {
  const { container } = wrapper(
    <GridObservationSummary
      height={900}
      proposal={proposal([
        { ...observation('ghz'), centralFrequency: { value: 0.2, unit: 'GHz' } },
        { ...observation('mhz'), centralFrequency: { value: 150, unit: 'MHz' } },
        { ...observation('precise'), centralFrequency: { value: 199.609375, unit: 'MHz' } },
        { ...observation('hz'), centralFrequency: { value: 9, unit: 'Hz' } },
        { ...observation('no-unit'), centralFrequency: { value: 10, unit: null } },
        { ...observation('missing'), centralFrequency: { value: null, unit: 'MHz' } }
      ])}
    />
  );
  expect(cell(container, 'precise', 'centralFrequency')).toHaveTextContent('199.609375 MHz');
  expect(cell(container, 'no-unit', 'centralFrequency')).toHaveTextContent('10');
  expect(cell(container, 'missing', 'centralFrequency')).toHaveTextContent('-');
  expect(sortedIds(container, 'centralFrequency')).toEqual([
    'missing',
    'hz',
    'no-unit',
    'mhz',
    'precise',
    'ghz'
  ]);
  expect(sortedIds(container, 'centralFrequency')).toEqual([
    'ghz',
    'precise',
    'mhz',
    'no-unit',
    'hz',
    'missing'
  ]);
});

test('displays and sorts continuum and spectral bandwidths in Hz', () => {
  const { container } = wrapper(
    <GridObservationSummary
      height={900}
      proposal={proposal([
        { ...observation('ghz'), bandwidth: { value: 0.2, unit: 'GHz' } },
        {
          ...observation('spectral', OBSERVING_MODE.SPECTRAL),
          bandwidth: { value: 150, unit: 'MHz' }
        },
        { ...observation('mhz'), bandwidth: { value: 10, unit: 'MHz' } },
        { ...observation('no-unit'), bandwidth: { value: 120000000, unit: null } },
        { ...observation('missing'), bandwidth: { value: null, unit: 'MHz' } }
      ])}
    />
  );
  expect(cell(container, 'ghz', 'bandwidth')).toHaveTextContent('0.20 GHz');
  expect(cell(container, 'spectral', 'bandwidth')).toHaveTextContent('150.00 MHz');
  expect(cell(container, 'no-unit', 'bandwidth')).toHaveTextContent('1.2e+8');
  expect(cell(container, 'missing', 'bandwidth')).toHaveTextContent('-');
  expect(sortedIds(container, 'bandwidth')).toEqual([
    'missing',
    'mhz',
    'no-unit',
    'spectral',
    'ghz'
  ]);
  expect(sortedIds(container, 'bandwidth')).toEqual([
    'ghz',
    'spectral',
    'no-unit',
    'mhz',
    'missing'
  ]);
});

test.each([
  [PstMode.FlowThrough, 'pstMode.options.0'],
  [PstMode.DetectedFilterbank, 'pstMode.options.1'],
  [PstMode.PulsarTiming, 'pstMode.options.2'],
  [null, '-']
])('displays PST data product for %s', (pstMode, expected) => {
  const obs = newSvObservation(OBSERVING_MODE.PST, 15);
  if (obs.observingMode !== OBSERVING_MODE.PST) throw new Error('Expected PST observation');
  const { container } = wrapper(
    <GridObservationSummary proposal={proposal([{ ...obs, id: 'pst', pstMode }])} />
  );
  expect(cell(container, 'pst', 'dataProducts')).toHaveTextContent(expected);
});

test('retains the compact science verification grid option', () => {
  const { container } = wrapper(
    <GridObservationSummary proposal={proposal([observation('obs')])} isScienceVerification />
  );
  expect(container.querySelector('[role="columnheader"][data-field="id"]')).not.toBeInTheDocument();
  expect(cell(container, 'obs', 'type')).toHaveTextContent('observationType.continuum');
});
