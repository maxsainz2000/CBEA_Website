import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EntryTable from './EntryTable';
import { BudgetEntry } from '@/lib/types';
import { deleteEntry } from '@/app/actions/entries';
import '@testing-library/jest-dom';

vi.mock('@/app/actions/entries', () => ({
  deleteEntry: vi.fn(),
  fetchEntriesAction: vi.fn(),
}));

const mockEntries: BudgetEntry[] = [
  {
    id: 'b1',
    type: 'income',
    description: 'Membership Fees',
    category: 'Fees',
    amount: 150000,
    date: '2025-01-15',
    semester: '1st Sem',
    academic_year: '2024-2025',
    notes: 'Test note',
    status: 'paid',
    entered_by: 'officer-1',
    created_at: '2025-01-15T00:00:00Z',
    updated_at: '2025-01-15T00:00:00Z',
  },
  {
    id: 'b2',
    type: 'expense',
    description: 'Office Supplies',
    category: 'Supplies',
    amount: 50000,
    date: '2025-01-16',
    semester: '1st Sem',
    academic_year: '2024-2025',
    notes: null,
    status: 'pending',
    entered_by: 'officer-1',
    created_at: '2025-01-16T00:00:00Z',
    updated_at: '2025-01-16T00:00:00Z',
  },
];

describe('EntryTable Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty table when no entries are provided', () => {
    render(<EntryTable entries={[]} />);
    expect(screen.getByTestId('admin-entry-table')).toBeDefined();
    expect(screen.getByText('No records found in the database.')).toBeDefined();
  });

  it('renders entries in a table with appropriate details', () => {
    render(<EntryTable entries={mockEntries} />);

    expect(screen.getByTestId('admin-entry-table')).toBeDefined();
    expect(screen.getByText('Membership Fees')).toBeDefined();
    expect(screen.getByText('Office Supplies')).toBeDefined();

    // Amount checks
    expect(screen.getByText('+₱1,500.00')).toBeDefined();
    expect(screen.getByText('-₱500.00')).toBeDefined();

    // Type checks
    expect(screen.getByText('Income')).toBeDefined();
    expect(screen.getByText('Expense')).toBeDefined();

    // Edit/Delete buttons exist
    const editBtn = screen.getByTestId('edit-btn-b1');
    expect(editBtn).toBeDefined();
    expect(editBtn.getAttribute('href')).toBe('/admin/edit/b1');
    expect(screen.getByTestId('delete-btn-b1')).toBeDefined();
  });

  it('handles delete confirmation flow correctly (showing Cancel/Confirm buttons)', async () => {
    render(<EntryTable entries={mockEntries} />);

    const deleteBtn = screen.getByTestId('delete-btn-b1');
    fireEvent.click(deleteBtn);

    // Should show "Confirm Delete?" and "Cancel" buttons, hide "Edit" and "Delete"
    expect(screen.queryByTestId('delete-btn-b1')).toBeNull();
    expect(screen.queryByTestId('edit-btn-b1')).toBeNull();
    expect(screen.getByTestId('confirm-delete-b1')).toBeDefined();
    expect(screen.getByTestId('cancel-delete-b1')).toBeDefined();

    // Click cancel
    const cancelBtn = screen.getByTestId('cancel-delete-b1');
    fireEvent.click(cancelBtn);

    // Revert back to original buttons
    expect(screen.getByTestId('delete-btn-b1')).toBeDefined();
    expect(screen.getByTestId('edit-btn-b1')).toBeDefined();
    expect(screen.queryByTestId('confirm-delete-b1')).toBeNull();
    expect(screen.queryByTestId('cancel-delete-b1')).toBeNull();
  });

  it('focuses Confirm button when delete confirmation is shown', async () => {
    render(<EntryTable entries={mockEntries} />);

    const deleteBtn = screen.getByTestId('delete-btn-b1');
    fireEvent.click(deleteBtn);

    const confirmBtn = screen.getByTestId('confirm-delete-b1');
    expect(confirmBtn).toHaveFocus();
  });

  it('calls deleteEntry action when confirming delete', async () => {
    (deleteEntry as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });

    render(<EntryTable entries={mockEntries} />);

    // Trigger delete confirmation
    fireEvent.click(screen.getByTestId('delete-btn-b2'));

    // Confirm
    const confirmBtn = screen.getByTestId('confirm-delete-b2');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(deleteEntry).toHaveBeenCalledTimes(1);
      expect(deleteEntry).toHaveBeenCalledWith('b2');
    });
  });

  it('renders error message when delete action fails', async () => {
    (deleteEntry as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: false,
      error: 'Cannot delete: record is locked.',
    });

    render(<EntryTable entries={mockEntries} />);

    // Trigger delete confirmation
    fireEvent.click(screen.getByTestId('delete-btn-b1'));

    // Confirm
    const confirmBtn = screen.getByTestId('confirm-delete-b1');
    fireEvent.click(confirmBtn);

    const errMsg = await screen.findByTestId('table-error-message');
    expect(errMsg.textContent).toContain('Cannot delete: record is locked.');
  });

  it('renders Load More button and handles loadMore action', async () => {
    const mockNextEntries: BudgetEntry[] = [
      {
        id: 'b3',
        type: 'income',
        description: 'New Fees',
        category: 'Fees',
        amount: 200000,
        date: '2025-01-17',
        semester: '1st Sem',
        academic_year: '2024-2025',
        notes: null,
        status: 'paid',
        entered_by: 'officer-1',
        created_at: '2025-01-17T00:00:00Z',
        updated_at: '2025-01-17T00:00:00Z',
      },
    ];

    const { fetchEntriesAction } = await import('@/app/actions/entries');
    vi.mocked(fetchEntriesAction).mockResolvedValue({
      status: 'ok',
      data: {
        entries: mockNextEntries,
        hasMore: false,
        totalCount: 3,
      },
    });

    render(
      <EntryTable
        entries={mockEntries}
        hasMoreInitial={true}
        semester="1st Sem"
      />
    );

    const loadMoreBtn = screen.getByTestId('admin-load-more-btn');
    expect(loadMoreBtn).toBeDefined();

    fireEvent.click(loadMoreBtn);

    await waitFor(() => {
      expect(fetchEntriesAction).toHaveBeenCalledWith({
        semester: '1st Sem',
        page: 2,
      });
      expect(screen.getByText('New Fees')).toBeDefined();
      expect(screen.queryByTestId('admin-load-more-btn')).toBeNull();
    });
  });

  it('announces Load More loading progress, appended count, and errors via a polite sr-only live region', async () => {
    const { fetchEntriesAction } = await import('@/app/actions/entries');
    let resolveFetch!: (value: Awaited<ReturnType<typeof fetchEntriesAction>>) => void;
    vi.mocked(fetchEntriesAction).mockImplementationOnce(
      () => new Promise((resolve) => { resolveFetch = resolve; })
    );

    render(
      <EntryTable
        entries={mockEntries}
        hasMoreInitial={true}
        semester="1st Sem"
      />
    );

    const statusRegion = screen.getByTestId('admin-load-more-status');
    expect(statusRegion).toHaveAttribute('role', 'status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveAttribute('aria-atomic', 'true');
    expect(statusRegion.className).toContain('sr-only');

    const loadMoreBtn = screen.getByTestId('admin-load-more-btn');
    loadMoreBtn.focus();
    fireEvent.click(loadMoreBtn);

    expect(statusRegion).toHaveTextContent('Loading more budget entries...');

    resolveFetch({
      status: 'ok',
      data: {
        entries: [
          { ...mockEntries[0], id: 'b3', description: 'Row 3' },
          { ...mockEntries[1], id: 'b4', description: 'Row 4' },
        ],
        hasMore: true,
        totalCount: 5,
      },
    });

    await waitFor(() => {
      expect(statusRegion).toHaveTextContent('Loaded 2 more budget entries.');
    });
    expect(loadMoreBtn).toHaveFocus();

    vi.mocked(fetchEntriesAction).mockResolvedValueOnce({
      status: 'error',
      message: 'Unable to fetch additional records.',
    });

    fireEvent.click(loadMoreBtn);

    await waitFor(() => {
      expect(statusRegion).toHaveTextContent('Unable to fetch additional records.');
    });
  });
});
