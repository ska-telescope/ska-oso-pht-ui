import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import PageBannerPPT from './PageBannerPPT';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import { PAGE_TEAM } from '@/utils/constants';

const mockNotifySuccess = vi.hoisted(() => vi.fn());
const mockNotifyError = vi.hoisted(() => vi.fn());
const mockSaveDraft = vi.hoisted(() => vi.fn());

vi.mock('@/utils/notify/useNotify', () => ({
  useNotify: () => ({ notifyError: mockNotifyError, notifySuccess: mockNotifySuccess })
}));

vi.mock('@/services/proposalWriter/useSaveDraft', () => ({
  useSaveDraft: () => ({
    saveDraft: mockSaveDraft,
    canSaveDraft: true
  })
}));

vi.mock('@/services/proposalWriter/useSubmitProposal', () => ({
  useSubmitProposal: () => ({ submitProposal: vi.fn() })
}));

vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/' })
}));

vi.mock('@ska-telescope/ska-login-page', () => ({
  isLoggedIn: vi.fn(() => true)
}));

vi.mock('@/services/axios/axiosAuthClient/axiosAuthClient', () => ({
  default: () => ({ axiosClient: {} })
}));

const wrapper = (component: React.ReactElement) => {
  return render(
    <StoreProvider>
      <ThemeA11yProvider>{component}</ThemeA11yProvider>
    </StoreProvider>
  );
};

describe('<PageBannerPPT />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('renders correctly', () => {
    wrapper(<PageBannerPPT pageNo={1} />);
  });

  describe('Save button', () => {
    const clickSave = () => {
      wrapper(<PageBannerPPT pageNo={PAGE_TEAM} />);
      screen.getByTestId('saveBtn').click();
    };

    test('confirms a successful save', async () => {
      mockSaveDraft.mockResolvedValue({ status: 'saved' });
      clickSave();
      await waitFor(() => expect(mockNotifySuccess).toHaveBeenCalledWith('saveBtn.success'));
      expect(mockNotifyError).not.toHaveBeenCalled();
    });

    test('shows the error of a failed save', async () => {
      mockSaveDraft.mockResolvedValue({ status: 'error', error: 'Save failed' });
      clickSave();
      await waitFor(() => expect(mockNotifyError).toHaveBeenCalledWith('Save failed'));
      expect(mockNotifySuccess).not.toHaveBeenCalled();
    });

    test('shows nothing for a save that was skipped', async () => {
      mockSaveDraft.mockResolvedValue({ status: 'skipped' });
      clickSave();
      await waitFor(() => expect(mockSaveDraft).toHaveBeenCalled());
      expect(mockNotifySuccess).not.toHaveBeenCalled();
      expect(mockNotifyError).not.toHaveBeenCalled();
    });
  });
});
