import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { storageObject, StoreProvider } from '@utils/storage/store';
import { PROPOSAL_TYPE } from '@utils/constants.ts';
import AddProposal from './AddProposal';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import TestProposalFormProvider from '@/models/proposals/testing/TestProposalFormProvider';
import { ProposalType } from '@/models/proposals/proposal';

const wrapper = (component: React.ReactElement, values?: Partial<ProposalType>) => {
  return render(component, {
    wrapper: ({ children }) => (
      <StoreProvider>
        <ThemeA11yProvider>
          <TestProposalFormProvider values={values}>{children}</TestProposalFormProvider>
        </ThemeA11yProvider>
      </StoreProvider>
    )
  });
};

const mockOSD = vi.hoisted(() => ({ isSV: false }));

// The store is shared between tests, so each starts without the previous test's proposal
beforeEach(() => {
  const { result, unmount } = renderHook(() => storageObject.useStore(), {
    wrapper: ({ children }) => <StoreProvider>{children}</StoreProvider>
  });
  act(() => result.current.clearApplication());
  unmount();
});

vi.mock('@ska-telescope/ska-login-page', () => ({
  isLoggedIn: () => true
}));

vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', () => ({
  useOSDAccessors: () => ({
    isSV: mockOSD.isSV,
    osdCycleId: 'CYCLE-1',
    osdCyclePolicy: {
      maxTargets: 1,
      maxObservations: 1
    }
  })
}));

describe('<AddProposal />', () => {
  test('renders correctly', () => {
    wrapper(<AddProposal />);
  });

  test('renders correctly when linking disabled', () => {
    wrapper(<AddProposal />);
  });
});

describe('Create button validation', () => {
  // A single store object, so TitleEntry's effects don't re-run every render
  const svStore = {
    application: {
      content1: [],
      content5: {}
    },
    updateAppContent1: vi.fn(),
    updateAppContent5: vi.fn()
  };

  afterEach(() => {
    vi.restoreAllMocks();
    mockOSD.isSV = false;
  });

  test.each([PROPOSAL_TYPE.STANDARD, PROPOSAL_TYPE.KEY_SCIENCE, PROPOSAL_TYPE.DIRECTOR_TIME])(
    'requires a valid title and a selected type (%s) for a normal cycle',
    async (type) => {
      const { container } = wrapper(<AddProposal />);
      fireEvent.change(screen.getByRole('textbox', { name: 'title.label' }), {
        target: { value: 'A short valid title' }
      });
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'createBtn.label' })).toBeDisabled()
      );

      fireEvent.click(container.querySelector(`#ProposalType-${type}`)!);
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'createBtn.label' })).toBeEnabled()
      );

      fireEvent.change(screen.getByRole('textbox', { name: 'title.label' }), {
        target: { value: '' }
      });
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'createBtn.label' })).toBeDisabled()
      );
    }
  );

  // The Landing page starts an SV proposal with its type
  test('uses the SV default without requiring a type selection', async () => {
    mockOSD.isSV = true;
    vi.spyOn(storageObject, 'useStore').mockReturnValue(svStore as any);
    const { container } = wrapper(<AddProposal />, {
      proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] }
    });
    expect(container.querySelector('[id^="ProposalType-"]')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'createBtn.label' })).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: 'title.label' }), {
      target: { value: 'A valid SV title' }
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'createBtn.label' })).toBeEnabled()
    );
  });
});
