// TargetFileImport.test.tsx
import { FormProvider, UseFormReturn } from 'react-hook-form';
import { ProposalType } from '@/models/proposals/proposal';
import { getProposalFormDefaults, useProposalForm } from '@/models/proposals/useProposalForm';
import { act, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as papaModule from 'papaparse';
import TargetFileImport from './TargetFileImport';
import {
  getTargetsSchema,
  newTarget,
  RADIAL_MOTION_TYPE,
  REFERENCE_COORDINATE_KIND,
  ReferenceCoordinateKind
} from '@/models/proposals/targets';

// Helper to get the exposed mock

// --- Mock dependencies ---
vi.mock('@ska-telescope/ska-gui-components', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ska-telescope/ska-gui-components')>();
  return {
    ...actual,
    FileUpload: ({ uploadFunction }: any) => (
      <button onClick={() => uploadFunction('fakeFile')}>Upload</button>
    ),
    FileUploadStatus: { PENDING: 'PENDING', OK: 'OK', ERROR: 'ERROR' }
  };
});

const notifyErrorMock = vi.fn();
const notifySuccessMock = vi.fn();

vi.mock('@/utils/notify/useNotify', () => ({
  useNotify: () => ({ notifyError: notifyErrorMock, notifySuccess: notifySuccessMock })
}));

vi.mock('@/utils/help/useHelp', () => ({
  useHelp: () => ({ setHelp: vi.fn() })
}));

vi.mock('@utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({ application: {} })
  }
}));

// ✅ Define parseMock inside the factory and expose it
vi.mock('papaparse', () => {
  const parseMock = vi.fn();
  return {
    default: { parse: parseMock },
    __parseMock: parseMock // expose for tests
  };
});
const getParseMock = () => (papaModule as any).__parseMock as ReturnType<typeof vi.fn>;

// The imported targets go to the global form, which owns them
let form: UseFormReturn<ProposalType>;
const renderImport = (referenceCoordinateType: ReferenceCoordinateKind) => {
  const Wrapper = () => {
    form = useProposalForm(undefined, { ...getProposalFormDefaults(), prslId: 'p1' });
    return (
      <FormProvider {...form}>
        <TargetFileImport referenceCoordinateType={referenceCoordinateType} />
      </FormProvider>
    );
  };
  render(<Wrapper />);
};

describe('TargetFileImport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ICRS success path', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({
        meta: { fields: ['name', 'ra', 'dec'] },
        data: [{ name: 'Target1', ra: '12:00:00', dec: '-45:00:00' }]
      });
    });

    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(notifySuccessMock).toHaveBeenCalled();
    expect(form.getValues('targets')).toHaveLength(1);
  });

  it('Galactic success path', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({
        meta: { fields: ['name', 'longitude', 'latitude'] },
        data: [{ name: 'TargetGal', longitude: '20', latitude: '10' }]
      });
    });

    renderImport(REFERENCE_COORDINATE_KIND.GALACTIC);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(notifySuccessMock).toHaveBeenCalled();
    const targets = form.getValues('targets');
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({
      name: 'TargetGal',
      referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.GALACTIC, l: 20, b: 10 },
      radialMotion: { type: RADIAL_MOTION_TYPE.VELOCITY, velocity: { value: 0, unit: 'km / s' } }
    });
  });

  it('imports targets the targets schema accepts', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({
        meta: { fields: ['name', 'longitude', 'latitude'] },
        data: [{ name: 'TargetGal', longitude: '20', latitude: '10' }]
      });
    });

    renderImport(REFERENCE_COORDINATE_KIND.GALACTIC);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(getTargetsSchema().safeParse(form.getValues('targets')).error).toBeUndefined();
  });

  it('ICRS invalid header', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({ meta: { fields: ['wrong', 'header'] }, data: [] });
    });

    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(notifyErrorMock).toHaveBeenCalled();
  });

  it('Galactic invalid header', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({ meta: { fields: ['bad', 'header'] }, data: [] });
    });

    renderImport(REFERENCE_COORDINATE_KIND.GALACTIC);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(notifyErrorMock).toHaveBeenCalled();
  });

  it('Partial row error', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({
        meta: { fields: ['name', 'ra', 'dec'] },
        data: [{ name: 'BadRow', ra: '', dec: '' }]
      });
    });

    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(notifyErrorMock).toHaveBeenCalled();
  });

  // Parses the rows given, as the file's rows under its header
  const importRows = (fields: string[], data: Record<string, string>[]) => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.complete({ meta: { fields }, data });
    });
    screen.getByRole('button', { name: 'Upload' }).click();
  };

  it('leaves out the rows that are not valid targets, and imports the rest', () => {
    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    importRows(
      ['name', 'ra', 'dec'],
      [
        { name: 'Good', ra: '12:00:00', dec: '-45:00:00' },
        { name: 'Bad RA', ra: '25:00:00', dec: '-45:00:00' },
        { name: 'No Dec', ra: '12:00:00', dec: '' }
      ]
    );

    expect(form.getValues('targets').map((target) => target.name)).toEqual(['Good']);
    expect(notifyErrorMock).toHaveBeenCalled();
    expect(notifySuccessMock).not.toHaveBeenCalled();
  });

  it("leaves out a row repeating a target's name, ignoring case", () => {
    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    act(() => {
      form.setValue('targets', [
        { ...newTarget('existing', REFERENCE_COORDINATE_KIND.ICRS), name: 'M2' }
      ]);
    });
    importRows(
      ['name', 'ra', 'dec'],
      [
        { name: 'm2', ra: '12:00:00', dec: '-45:00:00' },
        { name: 'M3', ra: '12:00:00', dec: '-45:00:00' },
        { name: 'm3', ra: '13:00:00', dec: '-40:00:00' }
      ]
    );

    expect(form.getValues('targets').map((target) => target.name)).toEqual(['M2', 'M3']);
    expect(notifyErrorMock).toHaveBeenCalled();
  });

  it('leaves out a Galactic row with an empty coordinate, rather than reading it as 0', () => {
    renderImport(REFERENCE_COORDINATE_KIND.GALACTIC);
    importRows(
      ['name', 'longitude', 'latitude'],
      [{ name: 'NoLat', longitude: '20', latitude: '' }]
    );

    expect(form.getValues('targets')).toEqual([]);
    expect(notifyErrorMock).toHaveBeenCalled();
  });

  it('imports the names and coordinates trimmed', () => {
    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    importRows(['name', 'ra', 'dec'], [{ name: ' Spaced ', ra: ' 12:00:00 ', dec: '-45:00:00' }]);

    expect(form.getValues('targets')[0]).toMatchObject({
      name: 'Spaced',
      referenceCoordinate: { raStr: '12:00:00', decStr: '-45:00:00' }
    });
  });

  it('Parser error callback', () => {
    getParseMock().mockImplementation((_file, opts: any) => {
      opts.error('Parser failed');
    });

    renderImport(REFERENCE_COORDINATE_KIND.ICRS);
    screen.getByRole('button', { name: 'Upload' }).click();

    expect(notifyErrorMock).toHaveBeenCalled();
  });
});
