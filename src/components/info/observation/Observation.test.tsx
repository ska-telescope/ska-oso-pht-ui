import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import ObservationInfo from './Observation';
import {
  newSvObservation,
  OBSERVING_MODE,
  type ObservingMode
} from '@/models/proposals/observations';

const render_ = (mode: ObservingMode) =>
  render(<ObservationInfo observation={newSvObservation(mode, 15)} t={() => {}} />);

describe('ObservationInfo', () => {
  it('renders Continuum Grid', () => {
    const { container } = render_(OBSERVING_MODE.CONTINUUM);
    expect(container).not.toBeEmptyDOMElement();
  });

  it('renders Spectral Grid', () => {
    const { container } = render_(OBSERVING_MODE.SPECTRAL);
    expect(container).not.toBeEmptyDOMElement();
  });

  it('renders PST Grid', () => {
    const { container } = render_(OBSERVING_MODE.PST);
    expect(container).not.toBeEmptyDOMElement();
  });

  it('renders nothing for continuum and spectral line, which has no grid yet', () => {
    const { container } = render_(OBSERVING_MODE.CONTINUUM_SPECTRAL);
    expect(container).toBeEmptyDOMElement();
  });
});
