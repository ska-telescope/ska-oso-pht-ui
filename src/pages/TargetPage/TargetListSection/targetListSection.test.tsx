import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import TestProposalFormProvider from '@/models/proposals/testing/TestProposalFormProvider';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useFormContext, UseFormReturn } from 'react-hook-form';
import { ProposalType } from '@/models/proposals/proposal';
import { VELOCITY_TYPE } from '@utils/constants.ts';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import TargetListSection from './targetListSection';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';

// Exposes the global form, which holds the targets, links and calibration
let formProbe: UseFormReturn<ProposalType>;
const FormProbe = ({ onForm }: { onForm: (form: UseFormReturn<ProposalType>) => void }) => {
  onForm(useFormContext<ProposalType>());
  return null;
};
const keepForm = (form: UseFormReturn<ProposalType>) => {
  formProbe = form;
};

const tree = (component: React.ReactElement | null) => (
  <StoreProvider>
    <TestProposalFormProvider values={mockProposal}>
      <FormProbe onForm={keepForm} />
      <ThemeA11yProvider>{component}</ThemeA11yProvider>
    </TestProposalFormProvider>
  </StoreProvider>
);

const wrapper = (component: React.ReactElement) => render(tree(component));

// The icon's test ID is on a wrapper around its button
// The edit and delete icons are buttons named by their tool tips
const clickIcon = (toolTip: 'editTarget.toolTip' | 'deleteTarget.toolTip', index: number) =>
  fireEvent.click(screen.getAllByRole('button', { name: toolTip })[index]);

const mockProposal: Pick<ProposalType, 'targets' | 'targetObservation' | 'calibrationStrategy'> = {
  targets: [
    {
      id: '1',
      kind: 0,
      name: 'Target1',
      raStr: '12:00',
      decStr: '-45:00',
      vel: '1000',
      redshift: '0.01',
      velType: 'velocity'
    }
  ] as unknown as ProposalType['targets'],
  targetObservation: [{ targetId: '1' }] as ProposalType['targetObservation'],
  calibrationStrategy: []
};

vi.mock('@utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({
      application: {},
      help: {
        component: 'This is help text'
      },
      helpComponent: vi.fn(),
      helpComponentURL: vi.fn()
    })
  },
  StoreProvider: ({ children }: any) => <>{children}</>
}));

vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', () => ({
  useOSDAccessors: () => ({
    osdCycleId: 'CYCLE-1',
    osdCyclePolicy: {
      maxTargets: 1,
      maxObservations: 1
    }
  })
}));

describe('<TargetListSection />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders correctly', () => {
    wrapper(<TargetListSection />);
    expect(screen.getByRole('button', { name: 'addTarget.label' })).toBeInTheDocument();
  });

  it('switches tabs correctly', () => {
    wrapper(<TargetListSection />);
  });

  it('renders all FieldWrapper content', () => {
    wrapper(<TargetListSection />);

    expect(screen.getByText('Target1')).toBeInTheDocument();
    expect(screen.getByText('12:00')).toBeInTheDocument();
    expect(screen.getByText('-45:00')).toBeInTheDocument();
    expect(screen.getByText('0.01')).toBeInTheDocument();
  });

  describe('changing targets through the form', () => {
    // Valid coordinates, so the edit dialog's fields have no errors and it can be confirmed
    const target1 = {
      ...mockProposal.targets[0],
      raStr: '12:00:00.000',
      decStr: '-45:00:00.000',
      velType: VELOCITY_TYPE.VELOCITY
    };
    const target2 = { ...target1, id: '2', name: 'Target2' };
    const strategy = (observationIdRef: string) => ({
      observatoryDefined: true,
      id: `cal-${observationIdRef}`,
      observationIdRef,
      calibrators: null,
      notes: null
    });
    const original = { ...mockProposal };

    beforeEach(() => {
      Object.assign(mockProposal, {
        targets: [target1, target2],
        targetObservation: [
          { targetId: '1', observationId: 'o1', dataProductsSDPId: 'sdp1' },
          { targetId: '2', observationId: 'o2', dataProductsSDPId: 'sdp2' }
        ],
        calibrationStrategy: [strategy('o1'), strategy('o2')]
      });
    });

    afterEach(() => {
      Object.assign(mockProposal, original);
    });

    it('removes a deleted target with its links and calibration', async () => {
      wrapper(<TargetListSection />);

      clickIcon('deleteTarget.toolTip', 0);
      fireEvent.click(await screen.findByRole('button', { name: 'confirmBtn.label' }));

      await waitFor(() => {
        expect(formProbe.getValues('targets').map((t) => t.id)).toEqual(['2']);
      });
      expect(formProbe.getValues('targetObservation')).toEqual([
        { targetId: '2', observationId: 'o2', dataProductsSDPId: 'sdp2' }
      ]);
      expect(formProbe.getValues('calibrationStrategy')).toEqual([strategy('o2')]);
    });

    it('applies only the fields changed in the edit dialog', async () => {
      wrapper(<TargetListSection />);

      clickIcon('editTarget.toolTip', 0);
      const dialog = await screen.findByRole('dialog');
      const nameInput = within(dialog).getByRole('textbox', { name: 'name.label' });
      fireEvent.change(nameInput, { target: { value: 'Renamed' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'confirmBtn.label' }));

      await waitFor(() => {
        expect(formProbe.getValues('targets')[0].name).toBe('Renamed');
      });
      // The dialog is opened with the grid row, whose display columns are kept, as before; the
      // redshift is cleared for a velocity target
      expect(formProbe.getValues('targets')[0]).toEqual({
        ...target1,
        coord1: target1.raStr,
        coord2: target1.decStr,
        name: 'Renamed',
        redshift: ''
      });
      expect(formProbe.getValues('targets')[1]).toEqual(target2);
    });

    it('does not let an invalid edit be confirmed', async () => {
      wrapper(<TargetListSection />);

      clickIcon('editTarget.toolTip', 0);
      const dialog = await screen.findByRole('dialog');
      const nameInput = within(dialog).getByRole('textbox', { name: 'name.label' });
      fireEvent.change(nameInput, { target: { value: '  ' } });

      const confirm = within(dialog).getByRole('button', { name: 'confirmBtn.label' });
      await waitFor(() => expect(confirm).toBeDisabled());
      expect(formProbe.getValues('targets')).toEqual([target1, target2]);
    });

    it('keeps the changes after leaving the page and coming back', async () => {
      const { rerender } = wrapper(<TargetListSection />);

      clickIcon('deleteTarget.toolTip', 1);
      fireEvent.click(await screen.findByRole('button', { name: 'confirmBtn.label' }));
      await waitFor(() => expect(screen.queryByText('Target2')).not.toBeInTheDocument());

      rerender(tree(null));
      rerender(tree(<TargetListSection />));

      expect(screen.getByText('Target1')).toBeInTheDocument();
      expect(screen.queryByText('Target2')).not.toBeInTheDocument();
      expect(formProbe.getValues('targets').map((t) => t.id)).toEqual(['1']);
    });
  });
});
