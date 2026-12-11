import { afterEach, describe, expect, test, vi } from 'vitest';
import TestProposalFormProvider from '@/models/proposals/testing/TestProposalFormProvider';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useFormContext, UseFormReturn } from 'react-hook-form';
import { ProposalType } from '@/models/proposals/proposal';
import { newTarget, REFERENCE_COORDINATE_KIND } from '@/models/proposals/targets';
import '@testing-library/jest-dom';
import { storageObject, StoreProvider } from '@utils/storage/store';
import ObservationPage from './ObservationPage';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import { PAGE_OBSERVATION, PROPOSAL_TYPE, STATUS_ERROR, STATUS_OK } from '@/utils/constants';
import completeMockStore from '@/utils/MockStore';
import { newSvObservation, OBSERVING_MODE } from '@/models/proposals/observations';

// Exposes the global form, which holds the links and calibration
let formProbe: UseFormReturn<ProposalType>;
const FormProbe = ({ onForm }: { onForm: (form: UseFormReturn<ProposalType>) => void }) => {
  onForm(useFormContext<ProposalType>());
  return null;
};
const keepForm = (form: UseFormReturn<ProposalType>) => {
  formProbe = form;
};

const wrapper = (component: React.ReactElement, proposal?: Partial<ProposalType>) => {
  return render(
    <StoreProvider>
      <TestProposalFormProvider values={proposal}>
        <FormProbe onForm={keepForm} />
        <ThemeA11yProvider>{component}</ThemeA11yProvider>
      </TestProposalFormProvider>
    </StoreProvider>
  );
};
const lowObservation = () => newSvObservation(OBSERVING_MODE.CONTINUUM, 15);

const mockOSD = vi.hoisted(() => ({ maxObservations: 1 }));
vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', async () => {
  const { MockObservatoryDataFrontend } =
    await import('@services/axios/get/getObservatoryData/mockObservatoryDataFrontend');
  return {
    useOSDAccessors: () => ({
      autoLink: true,
      osdCycleId: 'CYCLE-1',
      osdCyclePolicy: {
        maxTargets: 1,
        maxObservations: mockOSD.maxObservations
      },
      osdLOW: MockObservatoryDataFrontend.capabilities.low,
      osdMID: MockObservatoryDataFrontend.capabilities.mid
    })
  };
});
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../components/layout/Shell/Shell', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));
vi.mock('./ObservationInPlace', () => ({
  default: () => <div data-testid="observationInPlaceStub" />
}));

const renderWithProposal = (proposal: Partial<ProposalType>, statuses: number[] = []) => {
  vi.spyOn(storageObject, 'useStore').mockReturnValue({
    ...completeMockStore,
    application: {
      ...completeMockStore.application,
      content1: statuses
    }
  } as any);
  wrapper(<ObservationPage />, { prslId: 'prp-1', ...proposal });
};

describe('<ObservationPage />', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockOSD.maxObservations = 1;
  });

  test('renders correctly', () => {
    wrapper(<ObservationPage />);
  });

  test('shows the observation when there is no target yet', () => {
    renderWithProposal({
      proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] },
      observations: [{ ...lowObservation(), id: 'obs-1' }]
    });

    expect(screen.getByTestId('observationInPlaceStub')).toBeInTheDocument();
    expect(screen.queryByTestId('noObservationsNotification')).not.toBeInTheDocument();
  });

  test('keeps showing an observation being edited while it is invalid', async () => {
    renderWithProposal({
      proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] },
      observations: []
    });

    act(() =>
      formProbe.setValue('observations', [
        {
          ...newSvObservation(OBSERVING_MODE.CONTINUUM, 15),
          integrationTime: { value: null, unit: 'h' }
        }
      ])
    );

    expect(await screen.findByTestId('observationInPlaceStub')).toBeInTheDocument();
  });

  test('marks the Observations page for an observation outside its band', async () => {
    renderWithProposal(
      {
        proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] },
        observations: []
      },
      Array(10).fill(STATUS_OK)
    );
    const lastObservationStatus = () =>
      vi.mocked(completeMockStore.updateAppContent1).mock.lastCall?.[0]?.[PAGE_OBSERVATION];
    const observation = newSvObservation(OBSERVING_MODE.CONTINUUM, 15);

    act(() => formProbe.setValue('observations', [observation]));
    await waitFor(() => expect(lastObservationStatus()).toBe(STATUS_OK));

    // Checking the band needs the OSD
    act(() =>
      formProbe.setValue('observations', [
        { ...observation, centralFrequency: { value: 400, unit: 'MHz' } }
      ])
    );
    await waitFor(() => expect(lastObservationStatus()).toBe(STATUS_ERROR));
  });

  test('shows the same no-observation message for every proposal type', () => {
    renderWithProposal({
      proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] },
      observations: []
    });

    expect(screen.queryByTestId('observationInPlaceStub')).not.toBeInTheDocument();
    expect(screen.getByText('error.noObservations')).toBeInTheDocument();
  });

  test('deleting an observation removes its links and calibration', async () => {
    mockOSD.maxObservations = 10;
    const strategy = (observationIdRef: string) => ({
      observatoryDefined: true,
      id: `cal-${observationIdRef}`,
      observationIdRef,
      calibrators: null,
      notes: null
    });
    const target = { ...newTarget('t1', REFERENCE_COORDINATE_KIND.ICRS), name: 'M2' };
    renderWithProposal({
      proposalType: { type: PROPOSAL_TYPE.STANDARD, subTypes: [] },
      observations: [
        { ...lowObservation(), id: 'obs-1' },
        { ...lowObservation(), id: 'obs-2' }
      ],
      targets: [target],
      targetObservation: [
        { targetId: 't1', observationId: 'obs-1', dataProductsSDPId: 'sdp-1' },
        { targetId: 't1', observationId: 'obs-2', dataProductsSDPId: 'sdp-2' }
      ],
      calibrationStrategy: [strategy('obs-1'), strategy('obs-2')]
    });

    fireEvent.click(within(screen.getAllByTestId('trashIcon')[0]).getByRole('button'));
    fireEvent.click(await screen.findByTestId('dialogConfirmationButton'));

    await waitFor(() => {
      expect(formProbe.getValues('targetObservation')).toEqual([
        { targetId: 't1', observationId: 'obs-2', dataProductsSDPId: 'sdp-2' }
      ]);
    });
    expect(formProbe.getValues('calibrationStrategy')).toEqual([strategy('obs-2')]);
    expect(formProbe.getValues('targets')).toEqual([target]);
  });
});
