import { describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import '@testing-library/jest-dom';
import GridTargets from './GridTargets';
import {
  newTarget,
  RADIAL_MOTION_TYPE,
  REFERENCE_COORDINATE_KIND,
  TargetInput
} from '@/models/proposals/targets';

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

const icrsTarget: TargetInput = {
  ...newTarget('target-icrs', REFERENCE_COORDINATE_KIND.ICRS),
  name: 'ICRS target',
  referenceCoordinate: {
    kind: REFERENCE_COORDINATE_KIND.ICRS,
    raStr: '12:30:00.0',
    decStr: '-45:00:00.0'
  },
  radialMotion: { type: RADIAL_MOTION_TYPE.VELOCITY, velocity: { value: 25, unit: 'km / s' } }
};

const galacticTarget: TargetInput = {
  ...newTarget('target-galactic', REFERENCE_COORDINATE_KIND.GALACTIC),
  name: 'Galactic target',
  referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.GALACTIC, l: 180, b: 45 },
  radialMotion: { type: RADIAL_MOTION_TYPE.REDSHIFT, redshift: 0.5 }
};

describe('<GridTargets />', () => {
  test('renders correctly', () => {
    wrapper(<GridTargets />);
  });

  test("shows an ICRS target's coordinates and velocity", () => {
    wrapper(<GridTargets targets={[icrsTarget]} />);

    expect(screen.getByText('ICRS target')).toBeInTheDocument();
    expect(screen.getByText('12:30:00.0')).toBeInTheDocument();
    expect(screen.getByText('-45:00:00.0')).toBeInTheDocument();
    expect(screen.getByText('25 km / s')).toBeInTheDocument();
  });

  test("shows a Galactic target's coordinates and redshift", () => {
    wrapper(<GridTargets targets={[galacticTarget]} />);

    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('0.5')).toBeInTheDocument();
  });

  test('passes the target to the delete and edit actions', () => {
    const deleteClicked = vi.fn();
    const editClicked = vi.fn();
    wrapper(
      <GridTargets deleteClicked={deleteClicked} editClicked={editClicked} targets={[icrsTarget]} />
    );

    fireEvent.click(within(screen.getByTestId('trashIcon')).getByRole('button'));
    fireEvent.click(within(screen.getByTestId('editIcon')).getByRole('button'));

    expect(deleteClicked).toHaveBeenCalledWith(icrsTarget);
    expect(editClicked).toHaveBeenCalledWith(icrsTarget);
  });
});
