import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import Visualization from './visualization';
import GetVisibility from '@services/axios/get/getVisibilitySVG/getVisibilitySVG.tsx';
import { newTarget, REFERENCE_COORDINATE_KIND } from '@/models/proposals/targets';

// Mock async API call
vi.mock('@services/axios/get/getVisibilitySVG/getVisibilitySVG.tsx', () => ({
  default: vi.fn()
}));

// Mock translation hook
vi.mock('@/services/i18n/useScopedTranslation', () => ({
  useScopedTranslation: () => ({
    t: (key: string) => key // passthrough
  })
}));

describe('Visualization', () => {
  const mockTarget = {
    ...newTarget('target-1', REFERENCE_COORDINATE_KIND.ICRS),
    name: 'Test Target',
    referenceCoordinate: {
      kind: REFERENCE_COORDINATE_KIND.ICRS,
      raStr: '12:34:56',
      decStr: '-45:00:00'
    }
  };

  it('shows loading placeholder while fetching', () => {
    (GetVisibility as any).mockResolvedValue({ data: '<svg>test</svg>' });

    render(<Visualization target={mockTarget} show={true} />);

    expect(screen.getByText('visualization.loading')).toBeInTheDocument();
  });

  it('renders SVG once loaded', async () => {
    (GetVisibility as any).mockResolvedValue({ data: '<svg>test</svg>' });

    render(<Visualization target={mockTarget} show={true} />);

    await waitFor(() => {
      const img = screen.getByRole('img');
      expect(img).toBeInTheDocument();
      expect(img.getAttribute('src')).toContain('data:image/svg+xml');
    });
  });

  it('renders nothing when show=false', () => {
    render(<Visualization target={mockTarget} show={false} />);
    expect(screen.queryByText('visualization.loading')).toBeNull();
  });

  it("looks up the visibility by an ICRS target's coordinates", async () => {
    (GetVisibility as any).mockResolvedValue({ data: '<svg>test</svg>' });

    render(<Visualization target={mockTarget} show={true} />);

    await waitFor(() => expect(GetVisibility).toHaveBeenCalledWith('12:34:56', '-45:00:00', 'LOW'));
  });

  it('does not look up the visibility of a Galactic target', () => {
    vi.mocked(GetVisibility).mockClear();
    const galactic = {
      ...newTarget('target-2', REFERENCE_COORDINATE_KIND.GALACTIC),
      referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.GALACTIC, l: 10, b: 20 }
    };

    render(<Visualization target={galactic} show={true} />);

    expect(GetVisibility).not.toHaveBeenCalled();
  });

  it('renders nothing when target is undefined', () => {
    render(<Visualization target={undefined} show={true} />);
    expect(screen.queryByText('visualization.loading')).toBeNull();
  });
});
