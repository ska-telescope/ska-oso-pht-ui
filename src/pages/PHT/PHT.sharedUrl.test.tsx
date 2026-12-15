import { render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import '@testing-library/jest-dom';
import { MemoryRouter, useLocation } from 'react-router';
import { StoreProvider } from '@utils/storage/store';
import { SKAThemeProvider, THEME_LIGHT } from '@ska-telescope/ska-gui-components';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import PHT from './PHT';
import { NAV, PATH, PROPOSAL_ID_QUERY_PARAM } from '@/utils/constants';

// Mounts PHT in the real router, so undo the global setup's mock of its hooks
vi.mock('react-router', async () => vi.importActual('react-router'));

vi.mock('@ska-telescope/ska-login-page', () => ({
  isLoggedIn: () => true
}));

vi.mock('@utils/storage/store', () => ({
  StoreProvider: ({ children }: React.PropsWithChildren) => <>{children}</>,
  storageObject: {
    useStore: () => ({
      application: {
        content5: { message: '', level: '', delay: 0 }
      },
      help: ['', '', ''],
      helpToggle: false,
      helpComponent: vi.fn(),
      helpComponentURL: vi.fn(),
      updateAppContent5: vi.fn()
    })
  }
}));

vi.mock('@/models/proposals/useProposalOda', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/models/proposals/useProposalOda')>()),
  saveValuesToOda: vi.fn().mockResolvedValue({ data: { id: 'prp-123' } })
}));

vi.mock('@/services/axios/axiosAuthClient/axiosAuthClient', () => ({
  default: () => ({ axiosClient: {}, refreshAuthToken: vi.fn() })
}));

vi.mock('@/services/axios/useAxiosInterceptor/useAxiosInterceptor', () => ({
  default: vi.fn(),
  useAxiosInterceptor: vi.fn()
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
    setHelp: vi.fn()
  })
}));

vi.mock('@ska-telescope/ska-gui-components', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    AppWrapper: () => <div>App wrapper</div>
  };
});

vi.mock('../LandingPage/LandingPage', () => ({
  default: () => <div>Landing page</div>
}));

const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <input aria-label="Current location" readOnly value={`${pathname}${search}`} />;
};

const renderAt = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <StoreProvider>
        <ThemeA11yProvider>
          <SKAThemeProvider themeMode={THEME_LIGHT} accessibilityMode={0}>
            <PHT
              themeMode=""
              setThemeMode={() => {}}
              accessibilityMode={0}
              setAccessibilityMode={() => {}}
              buttonVariant="blue"
              setButtonVariant={() => {}}
              flatten={false}
              setFlatten={() => {}}
            />
            <LocationProbe />
          </SKAThemeProvider>
        </ThemeA11yProvider>
      </StoreProvider>
    </MemoryRouter>
  );

describe('<PHT /> startup URL', () => {
  test.each([NAV[2]])('keeps a shared proposal URL at %s', async (path) => {
    const url = `${path}?${PROPOSAL_ID_QUERY_PARAM}=prp-123`;
    renderAt(url);

    expect(await screen.findByText('App wrapper')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Current location' })).toHaveValue(url);
  });

  test.each([
    [PATH[2], NAV[5]],
    [PATH[4], NAV[5]],
    [PATH[5], NAV[9]]
  ])('returns a shared entry URL at %s to %s', async (entryPath, parentPath) => {
    renderAt(`${entryPath}?${PROPOSAL_ID_QUERY_PARAM}=prp-123`);

    expect(await screen.findByText('App wrapper')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Current location' })).toHaveValue(
      `${parentPath}?${PROPOSAL_ID_QUERY_PARAM}=prp-123`
    );
  });

  test('still starts other pages from home', async () => {
    renderAt(NAV[2]);

    expect(await screen.findByText('App wrapper')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Current location' })).toHaveValue('/');
  });
});
