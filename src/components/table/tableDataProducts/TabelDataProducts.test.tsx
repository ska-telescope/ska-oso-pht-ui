import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import TableDataProducts from './TableDataProducts';

// --- Mocks ---
vi.mock('@utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({
      application: {}
    })
  }
}));

// Stub child components so we can assert they’re called
vi.mock('./tableDataProductsRow/TableDataProductsRow', () => ({
  default: ({ item }: any) => (
    <tr>
      <td>Row for {item.name}</td>
    </tr>
  )
}));

vi.mock('../tableContainer/TableContainer', () => ({
  default: ({ children }: any) => <section aria-label="table container">{children}</section>
}));

// --- Tests ---
describe('TableDataProducts', () => {
  it('renders rows for given data', () => {
    const mockData = [
      { id: 1, name: 'Product A' },
      { id: 2, name: 'Product B' }
    ];

    render(
      <TableDataProducts
        data={mockData}
        observations={[]}
        updateFunction={vi.fn()}
        deleteFunction={vi.fn()}
      />
    );

    const rows = screen.getAllByText(/^Row for/);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Row for Product A');
    expect(rows[1]).toHaveTextContent('Row for Product B');
  });

  it('renders inside TableContainer', () => {
    const mockData = [{ id: 1, name: 'Product A' }];

    render(<TableDataProducts data={mockData} observations={[]} updateFunction={vi.fn()} />);

    expect(screen.getByRole('region', { name: 'table container' })).toBeInTheDocument();
  });

  it('handles empty data gracefully', () => {
    render(<TableDataProducts data={[]} observations={[]} updateFunction={vi.fn()} />);
    expect(screen.queryByText(/^Row for/)).toBeNull();
  });
});
