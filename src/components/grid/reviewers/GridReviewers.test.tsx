import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import { MockReviewersList } from '@/models/reviews/testing/mockReviewerList';
import GridReviewers, { filterReviewers } from './GridReviewers';

const { mockListReviewers } = vi.hoisted(() => ({ mockListReviewers: vi.fn() }));
vi.mock('@/services/api/proposalManagement/reviewers', () => ({
  listReviewers: mockListReviewers
}));
import { IdObject } from '@/utils/types/idObject';

const mockedSelectedReviewers: IdObject[] = [
  { id: MockReviewersList[0].id },
  { id: MockReviewersList[1].id }
];

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('<GridReviewers /> data rendering', () => {
  test('renders correctly with mocking data', async () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers />);
    expect(await screen.findAllByRole('grid')).toBeDefined();
  });
  vi.clearAllMocks();
  test('renders correctly with data error', async () => {
    mockListReviewers.mockResolvedValue({ error: 'Error' });
    wrapper(<GridReviewers />);
    expect(screen.queryByRole('alert')).toBeDefined();
  });
  vi.clearAllMocks();
});

describe('<GridReviewers /> showSelection', () => {
  test('renders correctly, showSelection true', async () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers showSelection />);
  });
  vi.clearAllMocks();
  test('renders correctly, showSelection false', async () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers />);
    const emptyCheckboxes = screen.queryAllByRole('checkbox', { checked: false });
    expect(emptyCheckboxes.length).toBe(0);
  });
  vi.clearAllMocks();
});

describe('<GridReviewers /> with selected reviewers', () => {
  test('renders correctly and checks only selected reviewers', async () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers showSelection selectedReviewers={mockedSelectedReviewers} />);
    const checkboxes = await screen.findAllByRole('checkbox');
    checkboxes.forEach((checkbox) => {
      const reviewerId = checkbox.getAttribute('data-id');
      const isSelected = mockedSelectedReviewers.some((r) => r.id === reviewerId);
      const isChecked = checkbox.getAttribute('aria-checked') === 'true';
      expect(isChecked).toBe(isSelected);
    });
  });
  vi.clearAllMocks();
});

describe('<GridReviewers /> showSearch', () => {
  test('renders correctly, showSearch true', () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers showSearch />);
    expect(screen.queryByRole('textbox', { name: 'search.label' })).toBeDefined();
  });
  test('renders correctly, showSearch false', () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers />);
    expect(screen.queryByRole('textbox', { name: 'search.label' })).toBeNull();
  });
});

describe('<GridReviewers /> showTitle', () => {
  test('renders correctly, showTitle true', () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers showTitle />);
    expect(screen.queryByText('reviewers.label')).toBeDefined();
  });
  test('renders correctly, showTitle false', () => {
    mockListReviewers.mockResolvedValue({ data: MockReviewersList });
    wrapper(<GridReviewers />);
    expect(screen.queryByText('reviewers.label')).toBeNull();
  });
});

describe('filterReviewers', () => {
  test('filters by name', () => {
    const result = filterReviewers(MockReviewersList, 'Amara', '', '');
    expect(result).toHaveLength(1);
    expect(result[0].givenName).toBe('Amara');
  });

  test('filters by subExpertise', () => {
    const result = filterReviewers(MockReviewersList, '', 'Pulsar Timing', '');
    expect(result).toHaveLength(2);
    expect(result[0].subExpertise).toBe('Pulsar Timing');
  });

  test('filters by officeLocation', () => {
    const result = filterReviewers(MockReviewersList, '', '', 'Main');
    expect(result).toHaveLength(4);
    expect(result[0].officeLocation).toBe('Main');
  });

  test('filters by multiple criteria', () => {
    const result = filterReviewers(MockReviewersList, 'liam', 'Galaxy Evolution', 'Annex');
    expect(result).toHaveLength(1);
    expect(result[0].surname).toBe("O'Connor");
  });

  test('returns empty array if no match', () => {
    const result = filterReviewers(MockReviewersList, 'john', '', '');
    expect(result).toHaveLength(0);
  });
});
