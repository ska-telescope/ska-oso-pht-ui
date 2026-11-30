import { describe, expect, test } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import '@testing-library/jest-dom';
import ProposalDisplay from './ProposalDisplay';
import { getProposalFormDefaults } from '@/models/proposals/useProposalForm';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import { newObservation, newSvObservation, OBSERVING_MODE } from '@/models/proposals/observations';
import { BAND_1_STR, PROPOSAL_TYPE, SA_AA2 } from '@/utils/constants';
import phtTranslations from '@/locales/en/pht.json';

vi.mock('@/services/i18n/useScopedTranslation', () => ({
  useScopedTranslation: () => ({
    t: (key: string) => {
      if (key === 'telescopes.label') return phtTranslations.telescopes.label;
      if (key === 'telescopes.name.1') return phtTranslations.telescopes.name['1'];
      if (key === 'telescopes.name.2') return phtTranslations.telescopes.name['2'];
      return key;
    }
  })
}));

vi.mock('@/components/icon/skaoIcon/skaoIcon', () => ({
  default: () => <span data-testid="skao-logo" />
}));

const wrapper = (component: React.ReactElement) => {
  return render(
    <StoreProvider>
      <ThemeA11yProvider>{component}</ThemeA11yProvider>
    </StoreProvider>
  );
};

describe('<ProposalDisplay />', () => {
  const mockActionConfirm = vi.fn();
  const mockActionClose = vi.fn();
  test('renders if null proposal', () => {
    wrapper(<ProposalDisplay proposal={null} open={false} onClose={vi.fn()} onConfirm={vi.fn()} />);
  });
  test('renders correctly ( no type )', () => {
    wrapper(
      <ProposalDisplay
        proposal={{
          ...getProposalFormDefaults(),
          title: '',
          proposalType: { type: null, subTypes: [] },
          scienceCategory: null,
          abstract: ''
        }}
        open={true}
        onClose={mockActionClose}
        onConfirm={mockActionConfirm}
      />
    );
    screen.getByTestId('cancelButtonTestId').click();
    expect(mockActionClose).toBeCalled();
  });
  test('renders correctly ( standard type with sub-type )', () => {
    wrapper(
      <ProposalDisplay
        proposal={{
          ...getProposalFormDefaults(),
          title: '',
          proposalType: { type: 'standard_proposal', subTypes: ['target_of_opportunity'] },
          scienceCategory: 1,
          abstract: 'This is an abstract for a proposal.'
        }}
        open={true}
        onClose={mockActionClose}
        onConfirm={mockActionConfirm}
      />
    );
    expect(screen.getByText('proposalType.title.standard_proposal')).toBeInTheDocument();
    expect(screen.getByText('proposalAttribute.title.target_of_opportunity')).toBeInTheDocument();
  });

  test('shows the proposal header without the SKAO logo', () => {
    wrapper(
      <ProposalDisplay
        proposal={{ ...getProposalFormDefaults(), title: 'Proposal title', prslId: 'prsl-1' }}
        open
        onClose={mockActionClose}
      />
    );
    expect(screen.getByTestId('proposal-title-latex')).toHaveTextContent('Proposal title');
    expect(screen.getByTestId('proposal-title-latex').parentElement).toHaveTextContent(
      /^Proposal title$/
    );
    expect(screen.getByText('prsl-1')).toBeInTheDocument();
    expect(screen.queryByTestId('skao-logo')).not.toBeInTheDocument();
  });

  test.each([
    [PROPOSAL_TYPE.SCIENCE_VERIFICATION, true],
    [PROPOSAL_TYPE.STANDARD, false]
  ])('configures the observation grid for %s', (type, isSV) => {
    wrapper(
      <ProposalDisplay
        proposal={{
          ...getProposalFormDefaults(),
          proposalType: { type, subTypes: [] },
          observations: [{ ...newSvObservation(OBSERVING_MODE.CONTINUUM, 15), id: 'obs-1' }]
        }}
        open
        onClose={mockActionClose}
      />
    );
    const grid = screen.getByTestId('investigatorsTableId');
    const headers = within(grid).getAllByRole('columnheader');
    expect(grid.querySelector('[role="columnheader"][data-field="id"]') !== null).toBe(!isSV);
    expect(grid.parentElement).toHaveStyle({ height: isSV ? 'auto' : '300px' });
    expect(grid.querySelector('.MuiDataGrid-footerContainer') !== null).toBe(!isSV);
    if (isSV) {
      expect(grid.parentElement?.parentElement).toHaveStyle({
        borderBottomWidth: '1px',
        borderBottomStyle: 'solid',
        marginBottom: '8px'
      });
    }
    for (const header of headers) {
      expect(header.classList.contains('MuiDataGrid-columnHeader--sortable')).toBe(!isSV);
      if (isSV) {
        fireEvent.click(header);
        expect(header).not.toHaveAttribute('aria-sort', 'ascending');
        expect(header).not.toHaveAttribute('aria-sort', 'descending');
      }
    }
  });

  test.each([
    [newSvObservation(OBSERVING_MODE.CONTINUUM, 15), 'SKA-Low'],
    [newObservation(BAND_1_STR, SA_AA2, OBSERVING_MODE.CONTINUUM, {}), 'SKA-Mid']
  ])('shows the telescope in the SV proposal details', (observation, expected) => {
    wrapper(
      <ProposalDisplay
        proposal={{
          ...getProposalFormDefaults(),
          proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] },
          observations: [observation]
        }}
        open
        onClose={mockActionClose}
      />
    );
    expect(screen.getByText('Telescope')).toBeInTheDocument();
    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(screen.queryByText('observationType.label')).not.toBeInTheDocument();
    expect(
      screen.getByTestId('investigatorsTableId').querySelector('[data-field="type"]')
    ).toBeInTheDocument();
  });

  test('shows an empty telescope when an SV proposal has no observation', () => {
    wrapper(
      <ProposalDisplay
        proposal={{
          ...getProposalFormDefaults(),
          proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] }
        }}
        open
        onClose={mockActionClose}
      />
    );
    const telescopeEntry = screen.getByText('Telescope').parentElement?.parentElement;
    expect(telescopeEntry).toBeInTheDocument();
    expect(within(telescopeEntry!).getByTestId('emptyCell')).toBeInTheDocument();
  });

  test('does not show raw latex syntax in rendered title output', () => {
    const longLatexTitle = '$\\frac{1234567890123456789012345678901234567890}{x}$';

    wrapper(
      <ProposalDisplay
        proposal={{
          ...getProposalFormDefaults(),
          title: longLatexTitle,
          proposalType: { type: null, subTypes: [] },
          scienceCategory: null,
          abstract: ''
        }}
        open={true}
        onClose={mockActionClose}
        onConfirm={mockActionConfirm}
      />
    );

    const renderedFraction = document.querySelector('#title .katex .mfrac');
    expect(renderedFraction).toBeInTheDocument();
    const renderedLatex = document.querySelector('#title .katex-html');
    expect(renderedLatex).toBeInTheDocument();
    expect(renderedLatex).not.toHaveTextContent(/\\[a-zA-Z]+/);

    const titleContainer = screen.getByTestId('proposal-title-latex');
    expect(titleContainer).not.toHaveStyle({ textOverflow: 'ellipsis' });
    expect(titleContainer).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(titleContainer).toHaveStyle({ overflowX: 'auto' });
  });
});
