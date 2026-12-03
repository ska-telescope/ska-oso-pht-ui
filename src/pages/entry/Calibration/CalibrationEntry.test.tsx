import { describe, it, expect, vi, beforeEach } from 'vitest';
import TestProposalFormProvider from '@/models/proposals/testing/TestProposalFormProvider';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useFormContext, UseFormReturn } from 'react-hook-form';
import { ProposalType } from '@/models/proposals/proposal';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CalibrationEntry from './CalibrationEntry';
import { MemoryRouter } from 'react-router';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import {
  clearCalibratorLookupFailure,
  recordCalibratorLookupFailure,
  resetCalibratorLookupFailures
} from '@/models/proposals/calibratorLookupFailures';

// ----------------------
// MOCKS
// ----------------------

vi.mock('@utils/storage/store', async () => {
  const { newSvObservation, OBSERVING_MODE } = await import('@/models/proposals/observations');
  const { legacyObservationsFromForm } = await import('@/models/proposals/legacyObservations');
  const observation = {
    ...newSvObservation(OBSERVING_MODE.CONTINUUM, 15),
    id: 'obs-1',
    integrationTime: { value: 30, unit: 'min' as const }
  };
  return {
    storageObject: {
      useStore: () => ({
        application: {
          content2: {
            targets: [{ id: 'T1', name: 'Target A' }],
            targetObservation: [{ targetId: 'T1', observationId: 'obs-1' }],
            calibrationStrategy: [
              {
                observatoryDefined: true,
                id: 'cal-1',
                observationIdRef: 'obs-1',
                calibrators: [
                  {
                    targetId: '',
                    name: 'Hercules A',
                    calibrationIntent: 'flux',
                    durationSeconds: 600,
                    selectionStrategy: 'highest_elevation',
                    relativeToScan: 'before_each_scan',
                    notes: null
                  },
                  {
                    targetId: '',
                    name: 'Hercules A',
                    calibrationIntent: 'flux',
                    durationSeconds: 600,
                    selectionStrategy: 'highest_elevation',
                    relativeToScan: 'after_each_scan',
                    notes: null
                  }
                ],
                notes: null
              }
            ],
            // TODO BTN-3595 Seed the form directly once it no longer takes its observations from the store's legacy shape
            ...legacyObservationsFromForm([observation])
          }
        },
        updateAppContent2: vi.fn()
      })
    }
  };
});

vi.mock('@/utils/help/useHelp', () => ({
  useHelp: () => ({
    setHelp: vi.fn()
  })
}));

vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', () => ({
  useOSDAccessors: () => ({
    osdCyclePolicy: { calibrationFactoryDefined: false }
  })
}));

vi.mock('@/services/axios/get/getCalibratorList/getCalibratorList', () => ({
  default: vi.fn(async () => [
    {
      name: 'Calibrator X',
      durationMin: 5,
      calibrationIntent: 'TestIntent'
    }
  ])
}));

// ----------------------
// TESTS
// ----------------------

// Exposes the global form, which holds the calibration
let formProbe: UseFormReturn<ProposalType>;
const FormProbe = ({ onForm }: { onForm: (form: UseFormReturn<ProposalType>) => void }) => {
  onForm(useFormContext<ProposalType>());
  return null;
};
const keepForm = (form: UseFormReturn<ProposalType>) => {
  formProbe = form;
};

const theme = createTheme();
const tree = (component: React.ReactElement | null) => (
  <MemoryRouter>
    <ThemeA11yProvider>
      <ThemeProvider theme={theme}>
        <TestProposalFormProvider>
          <FormProbe onForm={keepForm} />
          {component}
        </TestProposalFormProvider>
      </ThemeProvider>
    </ThemeA11yProvider>
  </MemoryRouter>
);

const wrapper = (component: React.ReactElement) => render(tree(component));

describe('CalibrationEntry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    wrapper(<CalibrationEntry />);

    expect(screen.getByText('calibrator.desc')).toBeInTheDocument();
  });

  it("shows the linked observation's integration time", () => {
    wrapper(<CalibrationEntry />);

    const integrationTime = screen.getByTestId('integrationTime');
    expect(within(integrationTime).getByRole('textbox')).toHaveValue('30');
    expect(integrationTime).toHaveTextContent('min');
  });

  it('writes the comment to the calibration in the form, keeping its calibrators', () => {
    wrapper(<CalibrationEntry />);

    const comment = within(screen.getByTestId('commentId')).getByRole('textbox');
    fireEvent.change(comment, { target: { value: 'Please add a second scan' } });

    const [strategy] = formProbe.getValues('calibrationStrategy');
    expect(strategy.notes).toBe('Please add a second scan');
    expect(strategy.id).toBe('cal-1');
    expect(strategy.calibrators?.map((cal) => cal.relativeToScan)).toEqual([
      'before_each_scan',
      'after_each_scan'
    ]);
  });

  it('keeps the comment after leaving the page and coming back', () => {
    const { rerender } = wrapper(<CalibrationEntry />);
    fireEvent.change(within(screen.getByTestId('commentId')).getByRole('textbox'), {
      target: { value: 'Kept comment' }
    });

    rerender(tree(null));
    rerender(tree(<CalibrationEntry />));

    expect(within(screen.getByTestId('commentId')).getByRole('textbox')).toHaveValue(
      'Kept comment'
    );
  });

  describe('when the calibrator lookup failed', () => {
    beforeEach(() => {
      resetCalibratorLookupFailures();
    });

    const withoutCalibrators = () => {
      const [strategy] = formProbe.getValues('calibrationStrategy');
      formProbe.setValue('calibrationStrategy', [{ ...strategy, calibrators: null }]);
    };

    it('shows an error on the calibrator fields', () => {
      wrapper(<CalibrationEntry />);

      act(() => {
        withoutCalibrators();
        recordCalibratorLookupFailure('obs-1');
      });

      expect(screen.getAllByText('calibrator.lookupFailed')).toHaveLength(2);
    });

    it('shows no error once the calibrators have been found', () => {
      wrapper(<CalibrationEntry />);

      act(() => {
        withoutCalibrators();
        recordCalibratorLookupFailure('obs-1');
      });
      act(() => {
        clearCalibratorLookupFailure('obs-1');
      });

      expect(screen.queryByText('calibrator.lookupFailed')).not.toBeInTheDocument();
    });

    it('shows no error while the calibration still has the calibrators found before', () => {
      wrapper(<CalibrationEntry />);

      act(() => {
        recordCalibratorLookupFailure('obs-1');
      });

      expect(screen.queryByText('calibrator.lookupFailed')).not.toBeInTheDocument();
    });
  });
});
