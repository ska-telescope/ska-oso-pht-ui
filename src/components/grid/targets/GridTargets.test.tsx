import { describe, test } from 'vitest';
import { render } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import '@testing-library/jest-dom';
import GridTargets from './GridTargets';
import {
  REFERENCE_COORDINATE_TYPE_GALACTIC,
  REFERENCE_COORDINATE_TYPE_ICRS,
  VELOCITY_DEFINITION
} from '@/utils/constants';

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('<GridTargets />', () => {
  test('renders correctly', () => {
    wrapper(<GridTargets />);
  });
  test('renders correctly with rows', () => {
    wrapper(
      <GridTargets
        rows={[
          {
            kind: REFERENCE_COORDINATE_TYPE_GALACTIC.value,
            id: '1',
            name: 'Galactic target',
            b: 45.0,
            l: 180.0,
            redshift: '',
            velType: 0,
            vel: '',
            velUnit: 0,
            velocityDefinition: VELOCITY_DEFINITION.RADIO
          }
        ]}
      />
    );
  });
  test('renders correctly with rows, deleteClicked', () => {
    wrapper(
      <GridTargets
        deleteClicked={vi.fn()}
        rows={[
          {
            kind: REFERENCE_COORDINATE_TYPE_ICRS.value,
            id: '1',
            decStr: '-45:00:00.0',
            name: 'ICRS target',
            raStr: '12:30:00.0',
            redshift: '',
            velType: 0,
            vel: '',
            velUnit: 0,
            velocityDefinition: VELOCITY_DEFINITION.RADIO
          }
        ]}
      />
    );
  });
  test('renders correctly with rows, editClicked', () => {
    wrapper(
      <GridTargets
        editClicked={vi.fn()}
        rows={[
          {
            kind: REFERENCE_COORDINATE_TYPE_ICRS.value,
            id: '1',
            decStr: '-45:00:00.0',
            name: 'ICRS target',
            raStr: '12:30:00.0',
            redshift: '',
            velType: 0,
            vel: '',
            velUnit: 0,
            velocityDefinition: VELOCITY_DEFINITION.RADIO
          }
        ]}
      />
    );
  });
});
