import { render, screen, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, test, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import { MemoryRouter } from 'react-router';
import PHT from './PHT';
import { NAV, PATH, PROPOSAL_STATUS, SENSITIVITY_STATE } from '@/utils/constants';
import PutProposal from '@/services/axios/put/putProposal/putProposal';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import { AlertColorTypes, SKAThemeProvider, THEME_LIGHT } from '@ska-telescope/ska-gui-components';
import { linkTarget } from '@/utils/autoLinking/AutoLinking';
import * as proposalForm from '@/models/proposals/useProposalForm';
import { recordCalibratorLookupFailure } from '@/models/proposals/calibratorLookupFailures';

const mockNavigate = vi.fn();
const mockSetHelp = vi.fn();
const mockPathname = { current: PATH[0] };
const mockApplicationContent2 = { current: { id: 'prp-123' } as any };
const mockApplicationContent5 = { current: { message: '', level: '', delay: 0 } as any };

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: mockPathname.current }),
  MemoryRouter: ({ children }: React.PropsWithChildren) => <>{children}</>,
  Routes: () => null,
  Route: () => null
}));

vi.mock('@ska-telescope/ska-login-page', () => ({
  isLoggedIn: () => true
}));

vi.mock('@utils/storage/store', () => ({
  StoreProvider: ({ children }: React.PropsWithChildren) => <>{children}</>,
  storageObject: {
    useStore: () => ({
      application: {
        content2: mockApplicationContent2.current,
        content5: mockApplicationContent5.current
      },
      help: ['', '', ''],
      helpToggle: false,
      helpComponent: vi.fn(),
      helpComponentURL: vi.fn(),
      updateAppContent2: mockUpdateAppContent2,
      updateAppContent5: mockUpdateAppContent5
    })
  }
}));

vi.mock('@/services/axios/put/putProposal/putProposal', () => ({
  default: vi.fn().mockResolvedValue({ id: 'prp-123' })
}));

vi.mock('@/services/axios/axiosAuthClient/axiosAuthClient', () => ({
  default: () => ({ axiosClient: {}, refreshAuthToken: vi.fn() })
}));

vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', () => ({
  useOSDAccessors: () => ({
    autoLink: true,
    osdCloses: () => '',
    osdCountdown: '',
    osdCycleId: 'cycle-1',
    osdCycleDescription: 'Cycle 1',
    osdOpens: () => '',
    isSV: false
  })
}));

vi.mock('@/utils/help/useHelp', () => ({
  useHelp: () => ({
    setHelp: mockSetHelp
  })
}));

vi.mock('@ska-telescope/ska-gui-components', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    AppWrapper: () => <div data-testid="app-wrapper" />
  };
});

const wrapper = (component: React.ReactElement) => {
  return render(
    <MemoryRouter>
      <StoreProvider>
        <ThemeA11yProvider>
          <SKAThemeProvider themeMode={THEME_LIGHT} accessibilityMode={0}>
            {component}
          </SKAThemeProvider>
        </ThemeA11yProvider>
      </StoreProvider>
    </MemoryRouter>
  );
};

const noop = () => {};
const fullProps = {
  themeMode: '',
  setThemeMode: noop,
  accessibilityMode: 0,
  setAccessibilityMode: noop,
  buttonVariant: '',
  setButtonVariant: noop,
  flatten: false,
  setFlatten: noop
};

const { mockProposal, mockUpdateAppContent2, mockUpdateAppContent5 } = vi.hoisted(() => ({
  mockProposal: {
    id: 'prp-123',
    scienceCategory: null,
    abstract: 'Test abstract',
    targets: [{ id: 1, name: 'Target 1' }],
    observations: [] as any[],
    targetObservation: [] as any[],
    calibrationStrategy: [] as any[]
  },
  mockUpdateAppContent2: vi.fn(),
  mockUpdateAppContent5: vi.fn()
}));

// PHT's own effects (specifically the auto-repair one under test) don't depend on the routed
// page - stub the default '/' route so the test doesn't have to satisfy LandingPage's own
// data-loading requirements.
vi.mock('../LandingPage/LandingPage', () => ({
  default: () => <div data-testid="landing-page-stub" />
}));

vi.mock('@/utils/autoLinking/AutoLinking', () => ({
  linkTarget: vi.fn().mockResolvedValue({ success: true })
}));

const defaultProps = {
  themeMode: '',
  setThemeMode: () => {},
  accessibilityMode: 0,
  setAccessibilityMode: () => {},
  buttonVariant: 'blue',
  setButtonVariant: () => {},
  flatten: false,
  setFlatten: () => {}
};

const renderPHT = () => {
  const view = wrapper(<PHT {...defaultProps} />);
  const rerenderPHT = () => {
    view.rerender(
      <MemoryRouter>
        <StoreProvider>
          <ThemeA11yProvider>
            <SKAThemeProvider themeMode={THEME_LIGHT} accessibilityMode={0}>
              <PHT {...defaultProps} />
            </SKAThemeProvider>
          </ThemeA11yProvider>
        </StoreProvider>
      </MemoryRouter>
    );
  };

  return { ...view, rerenderPHT };
};

describe('<PHT />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname.current = PATH[0];
    mockApplicationContent2.current = { id: 'prp-123' };
    mockApplicationContent5.current = { message: '', level: '', delay: 0 };
  });

  test('renders correctly', () => {
    renderPHT();
  });

  test('renders the footer notification when a notification message is present', () => {
    mockApplicationContent5.current = {
      message: 'Test notification message',
      level: 'success',
      delay: 0
    };

    renderPHT();

    expect(screen.getByText('Test notification message')).toBeInTheDocument();
  });

  test('shows an error when a calibrator lookup fails, whichever page is open', () => {
    renderPHT();

    act(() => {
      recordCalibratorLookupFailure('obs-1');
    });

    expect(mockUpdateAppContent5).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'calibrator.lookupFailed', level: AlertColorTypes.Error })
    );
  });

  test('auto-saves when navigating between proposal pages', async () => {
    const { rerenderPHT } = renderPHT();

    mockPathname.current = NAV[1];
    rerenderPHT();

    mockPathname.current = NAV[2];
    rerenderPHT();

    await waitFor(() => {
      expect(PutProposal).toHaveBeenCalledWith({}, { id: 'prp-123' }, PROPOSAL_STATUS.DRAFT, {
        prslId: 'prp-123',
        cycle: '',
        title: '',
        proposalType: { type: null, subTypes: [] },
        abstract: '',
        scienceCategory: null,
        investigators: [],
        targets: [],
        targetObservation: [],
        calibrationStrategy: [],
        sciencePDF: null,
        technicalPDF: null,
        dataProducts: [],
        observations: []
      });
    });
  });

  test('auto-saves when navigating from proposal page to home', async () => {
    const { rerenderPHT } = renderPHT();

    mockPathname.current = NAV[3];
    rerenderPHT();

    mockPathname.current = PATH[0];
    rerenderPHT();

    await waitFor(() => {
      expect(PutProposal).toHaveBeenCalledWith({}, { id: 'prp-123' }, PROPOSAL_STATUS.DRAFT, {
        prslId: 'prp-123',
        cycle: '',
        title: '',
        proposalType: { type: null, subTypes: [] },
        abstract: '',
        scienceCategory: null,
        investigators: [],
        targets: [],
        targetObservation: [],
        calibrationStrategy: [],
        sciencePDF: null,
        technicalPDF: null,
        dataProducts: [],
        observations: []
      });
    });
  });

  test.each(['Latest summary before blur', '', 'word '.repeat(251).trim()])(
    'saves and synchronizes current RHF abstract on navigation without blur: %s',
    async (abstract) => {
      const formSpy = vi.spyOn(proposalForm, 'useProposalForm');
      try {
        mockApplicationContent2.current = { id: 'prp-123', abstract: 'Stale store summary' };
        mockPathname.current = NAV[2];
        const { rerenderPHT } = renderPHT();
        const form = formSpy.mock.results[formSpy.mock.results.length - 1].value;
        act(() => {
          form.setValue('abstract', abstract);
        });

        mockPathname.current = NAV[1];
        rerenderPHT();

        await waitFor(() => {
          expect(mockUpdateAppContent2).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'prp-123', abstract })
          );
          expect(PutProposal).toHaveBeenCalledWith(
            {},
            expect.objectContaining({ abstract: 'Stale store summary' }),
            PROPOSAL_STATUS.DRAFT,
            expect.objectContaining({ abstract })
          );
        });
      } finally {
        formSpy.mockRestore();
      }
    }
  );
});

describe('<PHT /> auto-repair for a linked target with no observation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(linkTarget).mockResolvedValue();
    mockProposal.targetObservation = [];
    mockApplicationContent2.current = mockProposal;
  });

  it('re-links the target as soon as the proposal loads, regardless of the current page', async () => {
    await act(async () => {
      wrapper(<PHT {...fullProps} />);
    });

    await waitFor(() => {
      expect(vi.mocked(linkTarget)).toHaveBeenCalledTimes(1);
    });

    expect(vi.mocked(linkTarget)).toHaveBeenCalledWith(
      mockProposal.targets[0],
      expect.objectContaining({ getValues: expect.any(Function) }),
      {},
      null
    );
  });

  it('does not re-run auto-link when a targetObservation entry already exists', async () => {
    mockProposal.targetObservation = [
      {
        targetId: 1,
        observationId: 'obs-1',
        dataProductsSDPId: 'sdp-1',
        sensitivity: { id: 1, title: 'Target 1', state: SENSITIVITY_STATE.DONE }
      }
    ];

    await act(async () => {
      wrapper(<PHT {...fullProps} />);
    });

    expect(linkTarget).not.toHaveBeenCalled();
  });
});
