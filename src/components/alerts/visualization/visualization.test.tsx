import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import Visualization from './visualization';
import GetVisibility from '@services/axios/get/getVisibilitySVG/getVisibilitySVG.tsx';

vi.mock('@services/axios/get/getVisibilitySVG/getVisibilitySVG.tsx', () => ({
  default: vi.fn()
}));

vi.mock('@/services/i18n/useScopedTranslation', () => ({
  useScopedTranslation: () => ({
    t: (key: string) => key
  })
}));

const getVisibility = vi.mocked(GetVisibility);
type Visibility = Awaited<ReturnType<typeof GetVisibility>>;
const plot = (svg: string) => ({ data: svg }) as Visibility;

describe('Visualization', () => {
  beforeEach(() => {
    getVisibility.mockReset();
  });

  it('shows loading placeholder while fetching', () => {
    getVisibility.mockReturnValue(new Promise<Visibility>(() => {}));

    render(<Visualization ra="12:34:56" dec="-45:00:00" />);

    expect(screen.getByText('visualization.loading')).toBeInTheDocument();
  });

  it('renders SVG once loaded', async () => {
    getVisibility.mockResolvedValue(plot('<svg>test</svg>'));

    render(<Visualization ra="12:34:56" dec="-45:00:00" />);

    const img = await screen.findByRole('img');
    expect(img.getAttribute('src')).toContain('data:image/svg+xml');
    expect(getVisibility).toHaveBeenCalledWith('12:34:56', '-45:00:00', 'LOW');
  });

  it('shows an error when the lookup fails', async () => {
    getVisibility.mockResolvedValue({ error: 'failed' });

    render(<Visualization ra="12:34:56" dec="-45:00:00" />);

    expect(await screen.findByText('visualization.error')).toBeInTheDocument();
  });

  it('does not show a late plot for earlier coordinates', async () => {
    let resolveFirst: (value: Visibility) => void = () => {};
    getVisibility
      .mockReturnValueOnce(new Promise<Visibility>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce(plot('<svg>second</svg>'));

    const { rerender } = render(<Visualization ra="12:34:56" dec="-45:00:00" />);
    rerender(<Visualization ra="01:00:00" dec="10:00:00" />);
    await screen.findByRole('img');
    resolveFirst(plot('<svg>first</svg>'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.getByRole('img').getAttribute('src')).toContain('second');
  });

  it('does not look the plot up again when re-rendered with the same coordinates', async () => {
    getVisibility.mockResolvedValue(plot('<svg>test</svg>'));

    const { rerender } = render(<Visualization ra="12:34:56" dec="-45:00:00" />);
    await screen.findByRole('img');
    rerender(<Visualization ra="12:34:56" dec="-45:00:00" />);

    expect(getVisibility).toHaveBeenCalledTimes(1);
  });
});
