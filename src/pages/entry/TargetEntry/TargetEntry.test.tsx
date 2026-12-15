import React from 'react';
import TestProposalFormProvider from '@/models/proposals/testing/TestProposalFormProvider';
import { describe, test, it, vi, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import { ThemeA11yProvider } from '@/utils/colors/ThemeAllyContext';
import TargetEntry, { getEntrySchema } from './TargetEntry';
import { useFormContext, UseFormReturn } from 'react-hook-form';
import { ProposalType } from '@/models/proposals/proposal';
import { linkTarget } from '@/utils/autoLinking/AutoLinking';
import { resolveCoordinates } from '@/services/api/proposalPreparation/coordinates';
import phtTranslations from '@/locales/en/pht.json';
import { newTarget, REFERENCE_COORDINATE_KIND, TargetInput } from '@/models/proposals/targets';
import { PROPOSAL_TYPE } from '@/utils/constants';

// Exposes the global form, which holds the entry and the targets
let formProbe: UseFormReturn<ProposalType>;
const FormProbe = ({ onForm }: { onForm: (form: UseFormReturn<ProposalType>) => void }) => {
  onForm(useFormContext<ProposalType>());
  return null;
};
const keepForm = (form: UseFormReturn<ProposalType>) => {
  formProbe = form;
};

const wrapper = (component: React.ReactElement, values?: Partial<ProposalType>) => {
  return render(
    <StoreProvider>
      <TestProposalFormProvider values={values}>
        <FormProbe onForm={keepForm} />
        <ThemeA11yProvider>{component}</ThemeA11yProvider>
      </TestProposalFormProvider>
    </StoreProvider>
  );
};

const mockOSD = vi.hoisted(() => ({ autoLink: true }));

vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', () => ({
  useOSDAccessors: () => ({
    autoLink: mockOSD.autoLink,
    osdCycleId: 'CYCLE-1',
    osdCyclePolicy: {
      maxTargets: 1,
      maxObservations: 1
    }
  })
}));

vi.mock('@/utils/autoLinking/AutoLinking', () => ({
  linkTarget: vi.fn()
}));

vi.mock('@/services/api/proposalPreparation/coordinates', () => ({
  resolveCoordinates: vi.fn(),
  RESOLVE_ERROR_UNKNOWN: 'API_UNKNOWN_ERROR'
}));

const mockNotifyError = vi.hoisted(() => vi.fn());
vi.mock('@/utils/notify/useNotify', () => ({
  useNotify: () => ({ notifyError: mockNotifyError, notifySuccess: vi.fn() })
}));

vi.mock('@utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({
      application: {},
      updateAppContent5: vi.fn(),
      helpComponent: vi.fn(),
      helpComponentURL: vi.fn()
    })
  },
  StoreProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

// The target entry's inputs and buttons, found by their labels (translation keys in tests)
const RA = 'skyDirection.label.1.0';
const DEC = 'skyDirection.label.2.0';
const nameInput = () => screen.getByRole('textbox', { name: 'name.label' });
const raInput = () => screen.getByRole('textbox', { name: RA });
const decInput = () => screen.getByRole('textbox', { name: DEC });
const velocityInput = () => screen.getByRole('spinbutton', { name: 'velocity.0.label' });
const addButton = () => screen.getByRole('button', { name: 'addTarget.label' });
const clearButton = () => screen.getByRole('button', { name: 'clearBtn.label' });
const resolveButton = () => screen.getByRole('button', { name: 'resolve.label' });

describe('<TargetEntry />', () => {
  test('renders correctly', () => {
    wrapper(<TargetEntry />);
  });
});

describe('<TargetEntry /> field pattern', () => {
  it("shows a new target's field pattern type, which can't be changed yet", () => {
    wrapper(<TargetEntry />);
    const fieldPattern = screen.getByRole('combobox', { name: 'fieldPattern.label' });
    expect(fieldPattern).toHaveTextContent('PointedMosaicParameters');
    expect(fieldPattern).toHaveAttribute('aria-disabled', 'true');
  });

  it('does not show the field pattern for science verification', () => {
    wrapper(<TargetEntry />, {
      proposalType: { type: PROPOSAL_TYPE.SCIENCE_VERIFICATION, subTypes: [] }
    });
    expect(screen.queryByRole('combobox', { name: 'fieldPattern.label' })).not.toBeInTheDocument();
  });
});

describe('<TargetEntry /> target limit', () => {
  it('disables adding a target once the cycle policy maxTargets is reached', async () => {
    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />, {
        targets: [
          { ...newTarget('existing', REFERENCE_COORDINATE_KIND.ICRS), name: 'Existing target' }
        ]
      });
    });

    await user.type(nameInput(), 'My Target');
    await user.type(raInput(), '12:34:56');
    await user.type(decInput(), '45:00:00');

    await waitFor(() => {
      expect(addButton()).toBeDisabled();
    });
  }, 15000);
});

describe('<TargetEntry /> coordinate system', () => {
  it('does not require the fields of an entry that is still empty', async () => {
    await act(async () => {
      wrapper(<TargetEntry />);
    });

    expect(raInput()).not.toBeRequired();
    expect(decInput()).not.toBeRequired();
  });

  it("shows the chosen coordinate system's inputs", async () => {
    const user = userEvent.setup();
    await act(async () => {
      wrapper(<TargetEntry />);
    });
    expect(raInput()).toBeInTheDocument();
    expect(decInput()).toBeInTheDocument();
    await user.type(raInput(), '1:00:00');

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'referenceCoordinates.label' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Galactic' }));

    // Galactic longitude and latitude replace right ascension and declination
    await waitFor(() =>
      expect(screen.getByRole('spinbutton', { name: 'skyDirection.label.1.1' })).toBeInTheDocument()
    );
    expect(screen.getByRole('spinbutton', { name: 'skyDirection.label.2.1' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: RA })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: DEC })).not.toBeInTheDocument();
  }, 15000);
});

describe('<TargetEntry /> velocity type', () => {
  it('checks only the velocity or redshift in use', async () => {
    const user = userEvent.setup();
    await act(async () => {
      wrapper(<TargetEntry />);
    });

    await user.type(nameInput(), 'M2');
    await user.type(raInput(), '21:33:27.02');
    await user.type(decInput(), '-00:49:23.7');
    await user.clear(velocityInput());
    await waitFor(() => expect(addButton()).toBeDisabled());

    // Redshift is in use now, so the missing velocity no longer stops the target being added
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'velocityType.label' }));
    fireEvent.click(await screen.findByRole('option', { name: 'velocity.1.label' }));
    await waitFor(() => expect(addButton()).toBeEnabled());
  }, 15000);
});

describe('<TargetEntry /> name validation', () => {
  it('flags a name already in the proposal as it is typed', async () => {
    const user = userEvent.setup();
    await act(async () => {
      wrapper(<TargetEntry />);
    });
    act(() => {
      formProbe.setValue('targets', [
        { ...newTarget('target-1', REFERENCE_COORDINATE_KIND.ICRS), name: 'M2' }
      ]);
    });

    const nameField = nameInput();
    await user.type(nameField, 'm2');
    await waitFor(() =>
      expect(screen.getByText(phtTranslations.addTarget.duplicateName)).toBeInTheDocument()
    );

    await user.type(nameField, '-new');
    await waitFor(() =>
      expect(screen.queryByText(phtTranslations.addTarget.duplicateName)).not.toBeInTheDocument()
    );
  }, 15000);
});

describe('<TargetEntry /> resolving and clearing', { timeout: 10000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a loading state and disables editing while coordinates are resolving', async () => {
    const mockedGetCoordinates = vi.mocked(resolveCoordinates);
    mockedGetCoordinates.mockReturnValue(new Promise(() => {}) as never);

    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />);
    });

    const nameField = nameInput();
    await user.type(nameField, 'Resolving target');

    await user.click(resolveButton());

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'resolve.label' })).not.toBeInTheDocument();
      expect(nameField).toBeDisabled();
    });
  });

  it('drops a lookup still running when the entry is cleared', async () => {
    let resolveLookup: ((value: unknown) => void) | undefined;
    vi.mocked(resolveCoordinates).mockReturnValue(
      new Promise((resolve) => {
        resolveLookup = resolve;
      }) as never
    );
    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />);
    });

    await user.type(nameInput(), 'Resolving target');
    await user.click(resolveButton());
    await user.click(clearButton());

    await waitFor(() => expect(nameInput()).toBeEnabled());
    expect(nameInput()).toHaveValue('');

    await act(async () => {
      resolveLookup?.({
        data: {
          referenceCoordinate: { kind: 'icrs', raStr: '01:02:03', decStr: '04:05:06' },
          radialMotion: { type: 'velocity', velocity: { value: 5, unit: 'km / s' } }
        }
      });
    });

    expect(raInput()).toHaveValue('');
    expect(decInput()).toHaveValue('');
  });

  it('fills in the coordinates and velocity found for the name', async () => {
    vi.mocked(resolveCoordinates).mockResolvedValue({
      data: {
        referenceCoordinate: { kind: 'icrs', raStr: '01:02:03', decStr: '04:05:06' },
        radialMotion: { type: 'velocity', velocity: { value: 5, unit: 'km / s' } }
      }
    });
    const user = userEvent.setup();
    await act(async () => {
      wrapper(<TargetEntry />);
    });

    await user.type(nameInput(), 'M31');
    await user.click(resolveButton());

    await waitFor(() => expect(raInput()).toHaveValue('01:02:03'));
    expect(decInput()).toHaveValue('04:05:06');
    expect(velocityInput()).toHaveValue(5);
  });

  it('ignores stale resolution responses after the form changes', async () => {
    let resolvePromiseResolver: ((value: unknown) => void) | undefined;
    const deferredResponse = new Promise<unknown>((resolve) => {
      resolvePromiseResolver = resolve;
    });

    vi.mocked(resolveCoordinates).mockReturnValue(deferredResponse as never);

    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />);
    });

    const nameField = nameInput();
    const raField = raInput();

    await user.type(nameField, 'Original target');
    await user.click(resolveButton());

    fireEvent.change(raField, { target: { value: '11:22:33' } });

    await act(async () => {
      resolvePromiseResolver?.({
        data: {
          referenceCoordinate: { kind: 'icrs', raStr: '01:02:03', decStr: '04:05:06' },
          radialMotion: { type: 'velocity', velocity: { value: 5, unit: 'km / s' } }
        }
      });
    });

    await waitFor(() => {
      expect(raField).toHaveValue('11:22:33');
    });
  });

  it('shows clear button only when at least one field has been entered', async () => {
    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />);
    });

    expect(screen.queryByRole('button', { name: 'clearBtn.label' })).not.toBeInTheDocument();

    const nameField = nameInput();
    await user.type(nameField, 'Temporary target');

    await waitFor(() => {
      expect(clearButton()).toBeInTheDocument();
    });
  });

  it('shows clear button once the coordinate system is changed', async () => {
    await act(async () => {
      wrapper(<TargetEntry />);
    });

    expect(screen.queryByRole('button', { name: 'clearBtn.label' })).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'referenceCoordinates.label' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Galactic' }));

    await waitFor(() => {
      expect(clearButton()).toBeInTheDocument();
    });
  });

  it('clears entered values when clear button is clicked', async () => {
    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />);
    });

    const nameField = nameInput();
    const raField = raInput();
    const decField = decInput();

    await user.type(nameField, 'Reset me');
    await user.type(raField, '10:20:30');
    await user.type(decField, '40:50:00');

    await waitFor(() => {
      expect(clearButton()).toBeInTheDocument();
    });

    await user.click(clearButton());

    await waitFor(() => {
      expect(nameField).toHaveValue('');
      expect(raField).toHaveValue('');
      expect(decField).toHaveValue('');
      expect(screen.queryByRole('button', { name: 'clearBtn.label' })).not.toBeInTheDocument();
    });
  });
});

describe('<TargetEntry /> auto-linking route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(linkTarget).mockResolvedValue();
  });

  afterEach(() => {
    mockOSD.autoLink = true;
  });

  const addTarget = async () => {
    const user = userEvent.setup();

    await act(async () => {
      wrapper(<TargetEntry />);
    });

    await user.type(nameInput(), 'My Target');
    await user.type(raInput(), '12:34:56');
    await user.type(decInput(), '45:00:00');

    await waitFor(() => {
      expect(addButton()).not.toBeDisabled();
    });

    await user.click(addButton());
  };

  it('links the target to the existing observation when the cycle auto-links', async () => {
    await addTarget();

    await waitFor(() => {
      expect(linkTarget).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(nameInput()).toHaveValue('');
    });
  }, 15000);

  it('does not link the target when the cycle does not auto-link', async () => {
    mockOSD.autoLink = false;

    await addTarget();

    expect(linkTarget).not.toHaveBeenCalled();
    expect(formProbe.getValues('targets')).toEqual([
      expect.objectContaining({
        name: 'My Target',
        referenceCoordinate: expect.objectContaining({ raStr: '12:34:56' })
      })
    ]);
    expect(nameInput()).toHaveValue('');
  }, 15000);

  it('adds an ICRS target with lead zeros on its coordinates', async () => {
    mockOSD.autoLink = false;
    const user = userEvent.setup();
    await act(async () => {
      wrapper(<TargetEntry />);
    });

    await user.type(nameInput(), 'My Target');
    await user.type(raInput(), '2:34:56');
    await user.type(decInput(), '-5:00:00');
    await waitFor(() => expect(addButton()).not.toBeDisabled());
    await user.click(addButton());

    await waitFor(() =>
      expect(formProbe.getValues('targets')[0]?.referenceCoordinate).toEqual({
        kind: REFERENCE_COORDINATE_KIND.ICRS,
        raStr: '02:34:56',
        decStr: '-05:00:00'
      })
    );
  }, 15000);

  it("names a solar system object's target after the object", async () => {
    mockOSD.autoLink = false;
    await act(async () => {
      wrapper(<TargetEntry />);
    });

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'referenceCoordinates.label' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Solar System Object' }));
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'name.label' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Mars' }));
    await waitFor(() => expect(addButton()).toBeEnabled());
    fireEvent.click(addButton());

    await waitFor(() =>
      expect(formProbe.getValues('targets')).toEqual([
        expect.objectContaining({
          name: 'Mars',
          referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.SPECIAL, name: 'Mars' },
          velocityDefinition: 'OPTICAL',
          referenceFrame: 'TOPOCENTRIC'
        })
      ])
    );
  }, 15000);

  it('keeps the target being entered out of the proposal, and drops it when closed', async () => {
    const user = userEvent.setup();
    const { unmount } = wrapper(<TargetEntry />);

    await user.type(nameInput(), 'Half typed');

    expect(formProbe.getValues()).not.toHaveProperty('editor');
    expect(formProbe.getValues('targets')).toEqual([]);

    unmount();
    wrapper(<TargetEntry />);
    expect(nameInput()).toHaveValue('');
  }, 15000);
});

describe('<TargetEntry /> resolve errors', () => {
  const resolveFails = async (response: unknown) => {
    vi.mocked(resolveCoordinates).mockResolvedValue(response as never);
    const user = userEvent.setup();
    wrapper(<TargetEntry />);
    await user.type(nameInput(), 'Unknown object');
    await user.click(resolveButton());
  };

  beforeEach(() => {
    mockNotifyError.mockClear();
  });

  it('shows the backend error in a pop-up rather than on the name field', async () => {
    const message = 'Object Unknown object not found in SIMBAD, NED or VizieR.';
    await resolveFails({ error: 'notFound', message });

    await waitFor(() => {
      expect(mockNotifyError).toHaveBeenCalledWith(message, expect.any(Number));
    });
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(nameInput()).not.toHaveAttribute('aria-invalid', 'true');
  }, 15000);

  it('falls back to our own message when the backend sends none', async () => {
    await resolveFails({ error: 'unavailable' });

    await waitFor(() => {
      expect(mockNotifyError).toHaveBeenCalledWith('resolve.error.unavailable', expect.any(Number));
    });
  }, 15000);

  it('shows a generic error when the lookup throws', async () => {
    vi.mocked(resolveCoordinates).mockRejectedValue(new Error('boom'));
    const user = userEvent.setup();
    wrapper(<TargetEntry />);
    await user.type(nameInput(), 'Unknown object');
    await user.click(resolveButton());

    await waitFor(() => {
      expect(mockNotifyError).toHaveBeenCalledWith(
        'resolve.error.API_UNKNOWN_ERROR',
        expect.any(Number)
      );
    });
  }, 15000);
});

// The target rules themselves are tested with the target schema (targets.test.tsx)
const icrsTarget: TargetInput = {
  ...newTarget('target-1', REFERENCE_COORDINATE_KIND.ICRS),
  name: 'M2',
  referenceCoordinate: {
    kind: REFERENCE_COORDINATE_KIND.ICRS,
    raStr: '21:33:27.02',
    decStr: '-00:49:23.7'
  }
};

// The field errors the schema gives an entry, by path
// Another of the proposal's targets, with the name given
const otherTarget = (id: string, name: string): TargetInput => ({
  ...newTarget(id, REFERENCE_COORDINATE_KIND.ICRS),
  name
});

const errorsFor = (values: TargetInput, targets: TargetInput[] = []) =>
  Object.fromEntries(
    (getEntrySchema(targets).safeParse({ targets: [values] }).error?.issues ?? []).map((issue) => [
      issue.path.join('.'),
      issue.message
    ])
  );

describe('target entry schema', () => {
  test('has the target rules', () => {
    expect(errorsFor(newTarget('target-1', REFERENCE_COORDINATE_KIND.ICRS))).toEqual({
      'targets.0.name': expect.any(String),
      'targets.0.referenceCoordinate.raStr': phtTranslations.skyDirection.error[1][0],
      'targets.0.referenceCoordinate.decStr': phtTranslations.skyDirection.error[2][0]
    });
    expect(errorsFor(icrsTarget)).toEqual({});
  });

  test("rejects another target's name, ignoring case", () => {
    expect(errorsFor(icrsTarget, [otherTarget('target-2', 'm2')])).toEqual({
      'targets.0.name': phtTranslations.addTarget.duplicateName
    });
    expect(errorsFor(icrsTarget, [otherTarget('target-2', 'M1')])).toEqual({});
  });

  test('lets an edited target keep its own name', () => {
    expect(errorsFor(icrsTarget, [otherTarget('target-1', 'M2')])).toEqual({});
  });

  test("shows a solar system object's repeated name on the object too", () => {
    const sso: TargetInput = {
      ...newTarget('target-1', REFERENCE_COORDINATE_KIND.SPECIAL),
      name: 'Mars',
      referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.SPECIAL, name: 'Mars' }
    };
    expect(errorsFor(sso, [otherTarget('target-2', 'Mars')])).toEqual({
      'targets.0.name': phtTranslations.addTarget.duplicateName,
      'targets.0.referenceCoordinate.name': phtTranslations.addTarget.duplicateName
    });
  });
});
