import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EntryForm, { EntryFormInitialData } from './EntryForm';
import { createEntry, updateEntry } from '@/app/actions/entries';

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

vi.mock('@/app/actions/entries', () => ({
  createEntry: vi.fn(),
  updateEntry: vi.fn(),
}));

const mockInitialData: EntryFormInitialData = {
  id: 'b1',
  type: 'income',
  description: 'Membership Fee Collection',
  category: 'Fees',
  amount: 1500, // decimal pesos -> ₱1,500.00 (form receives pesos, not centavos)
  date: '2025-01-15',
  semester: '1st Sem',
  academic_year: '2024-2025',
  notes: 'Notes text',
  status: 'paid',
  entered_by: 'officer-1',
  created_at: '2025-01-15T00:00:00Z',
  updated_at: '2025-01-15T00:00:00Z',
};

describe('EntryForm Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Add form with default empty values', () => {
    render(<EntryForm />);

    expect(screen.getByText('Add New Budget Record')).toBeDefined();
    
    // Default type is expense, check styling
    expect(screen.getByTestId('type-toggle-expense').className).toContain('bg-expense');
    expect(screen.getByTestId('type-toggle-income').className).not.toContain('bg-income');

    expect((screen.getByTestId('description-input') as HTMLInputElement).value).toBe('');
    expect((screen.getByTestId('category-input') as HTMLInputElement).value).toBe('');
    expect((screen.getByTestId('amount-input') as HTMLInputElement).value).toBe('');
    expect((screen.getByTestId('notes-input') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByTestId('semester-input') as HTMLSelectElement).value).toBe('1st Sem');
    expect((screen.getByTestId('academic-year-input') as HTMLInputElement).value).toBe('2025-2026');
    expect((screen.getByTestId('status-input') as HTMLSelectElement).value).toBe('paid');
  });

  it('renders Edit form with initial data values', () => {
    render(<EntryForm initialData={mockInitialData} />);

    expect(screen.getByText('Edit Budget Record')).toBeDefined();
    
    // Type is income, check styling
    expect(screen.getByTestId('type-toggle-income').className).toContain('bg-income');
    expect(screen.getByTestId('type-toggle-expense').className).not.toContain('bg-expense');

    expect((screen.getByTestId('description-input') as HTMLInputElement).value).toBe('Membership Fee Collection');
    expect((screen.getByTestId('category-input') as HTMLInputElement).value).toBe('Fees');
    expect((screen.getByTestId('amount-input') as HTMLInputElement).value).toBe('1500'); // form receives pesos, not centavos
    expect((screen.getByTestId('notes-input') as HTMLTextAreaElement).value).toBe('Notes text');
    expect((screen.getByTestId('semester-input') as HTMLSelectElement).value).toBe('1st Sem');
    expect((screen.getByTestId('academic-year-input') as HTMLInputElement).value).toBe('2024-2025');
    expect((screen.getByTestId('status-input') as HTMLSelectElement).value).toBe('paid');
  });

  it('toggles transaction type on button click', () => {
    render(<EntryForm />);

    const incomeToggle = screen.getByTestId('type-toggle-income');
    const expenseToggle = screen.getByTestId('type-toggle-expense');

    // Default: expense
    expect(expenseToggle.className).toContain('bg-expense');

    // Click income
    fireEvent.click(incomeToggle);
    expect(incomeToggle.className).toContain('bg-income');
    expect(expenseToggle.className).not.toContain('bg-expense');
  });

  it('toggles aria-checked on type buttons and manages tabIndex', () => {
    render(<EntryForm />);

    const incomeToggle = screen.getByTestId('type-toggle-income');
    const expenseToggle = screen.getByTestId('type-toggle-expense');

    // Default: expense
    expect(expenseToggle.getAttribute('aria-checked')).toBe('true');
    expect(incomeToggle.getAttribute('aria-checked')).toBe('false');
    expect(expenseToggle.getAttribute('tabIndex')).toBe('0');
    expect(incomeToggle.getAttribute('tabIndex')).toBe('-1');

    // Click income
    fireEvent.click(incomeToggle);
    expect(incomeToggle.getAttribute('aria-checked')).toBe('true');
    expect(expenseToggle.getAttribute('aria-checked')).toBe('false');
    expect(incomeToggle.getAttribute('tabIndex')).toBe('0');
    expect(expenseToggle.getAttribute('tabIndex')).toBe('-1');
  });

  it('navigates with arrow keys, wrapping focus and selection', () => {
    render(<EntryForm />);

    const incomeToggle = screen.getByTestId('type-toggle-income');
    const expenseToggle = screen.getByTestId('type-toggle-expense');

    expenseToggle.focus();
    expect(document.activeElement).toBe(expenseToggle);

    // Press ArrowRight -> focuses income
    fireEvent.keyDown(expenseToggle, { key: 'ArrowRight' });
    expect(incomeToggle.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(incomeToggle);

    // Press ArrowLeft -> focuses expense
    fireEvent.keyDown(incomeToggle, { key: 'ArrowLeft' });
    expect(expenseToggle.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(expenseToggle);

    // Press ArrowDown -> focuses income
    fireEvent.keyDown(expenseToggle, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(incomeToggle);

    // Press ArrowUp -> focuses expense
    fireEvent.keyDown(incomeToggle, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(expenseToggle);
  });

  it('initializes date to empty then updates to today in useEffect', () => {
    const todayStr = new Date().toISOString().split('T')[0];
    render(<EntryForm />);
    const dateInput = screen.getByTestId('date-input') as HTMLInputElement;
    expect(dateInput.value).toBe(todayStr);
  });

  it('triggers client-side validations on empty inputs', async () => {
    render(<EntryForm />);

    const submitBtn = screen.getByTestId('submit-form-button');
    fireEvent.click(submitBtn);

    // Should show error validation messages
    const errorDesc = await screen.findByTestId('error-description');
    const errorCat = await screen.findByTestId('error-category');
    const errorAmt = await screen.findByTestId('error-amount');

    expect(errorDesc.textContent).toContain('required');
    expect(errorCat.textContent).toContain('required');
    expect(errorAmt.textContent).toContain('required');
    
    expect(createEntry).not.toHaveBeenCalled();
  });

  it('triggers client-side validation on zero amount', async () => {
    render(<EntryForm />);

    fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'New Chair' } });
    fireEvent.change(screen.getByTestId('category-input'), { target: { value: 'Equipment' } });
    fireEvent.change(screen.getByTestId('amount-input'), { target: { value: '0' } });

    const submitBtn = screen.getByTestId('submit-form-button');
    fireEvent.click(submitBtn);

    const errorAmt = await screen.findByTestId('error-amount');
    expect(errorAmt.textContent).toContain('Amount must be greater than zero');
    expect(createEntry).not.toHaveBeenCalled();
  });

  it('submits form successfully and calls createEntry action for Add mode', async () => {
    (createEntry as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });

    render(<EntryForm />);

    // Fill form
    fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'New Chair' } });
    fireEvent.change(screen.getByTestId('category-input'), { target: { value: 'Equipment' } });
    fireEvent.change(screen.getByTestId('amount-input'), { target: { value: '15000' } });
    fireEvent.change(screen.getByTestId('academic-year-input'), { target: { value: '2025-2026' } });

    // Submit
    fireEvent.click(screen.getByTestId('submit-form-button'));

    await waitFor(() => {
      expect(createEntry).toHaveBeenCalledTimes(1);
      expect(createEntry).toHaveBeenCalledWith({
        type: 'expense',
        description: 'New Chair',
        category: 'Equipment',
        amount: 15000,
        date: expect.any(String),
        semester: '1st Sem',
        academic_year: '2025-2026',
        notes: null,
        status: 'paid',
      });
      expect(mockPush).toHaveBeenCalledWith('/admin');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('submits form successfully and calls updateEntry action for Edit mode', async () => {
    (updateEntry as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });

    render(<EntryForm initialData={mockInitialData} />);

    // Edit description
    fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'Updated Membership Fee' } });

    // Submit
    fireEvent.click(screen.getByTestId('submit-form-button'));

    await waitFor(() => {
      expect(updateEntry).toHaveBeenCalledTimes(1);
      expect(updateEntry).toHaveBeenCalledWith('b1', {
        type: 'income',
        description: 'Updated Membership Fee',
        category: 'Fees',
        amount: 1500,
        date: '2025-01-15',
        semester: '1st Sem',
        academic_year: '2024-2025',
        notes: 'Notes text',
        status: 'paid',
      });
      expect(mockPush).toHaveBeenCalledWith('/admin');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('renders server validation errors returned by action', async () => {
    (createEntry as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: false,
      error: 'Form validation failed.',
      validationErrors: {
        description: ['Description is too short.'],
      },
    });

    render(<EntryForm />);

    fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'a' } });
    fireEvent.change(screen.getByTestId('category-input'), { target: { value: 'Equipment' } });
    fireEvent.change(screen.getByTestId('amount-input'), { target: { value: '15000' } });

    fireEvent.click(screen.getByTestId('submit-form-button'));

    const errorDesc = await screen.findByTestId('error-description');
    const serverErr = await screen.findByTestId('form-server-error');

    expect(errorDesc.textContent).toContain('Description is too short.');
    expect(serverErr.textContent).toContain('Form validation failed.');
  });

  describe('Accessible validation and instructions', () => {
    it('renders required-field note, aria-hidden asterisks, aria-required, and persistent format hints', () => {
      render(<EntryForm />);

      expect(screen.getByText(/Fields marked with/i)).toBeDefined();

      const requiredControlIds = [
        'description',
        'category',
        'amount',
        'date',
        'semester',
        'academic_year',
      ];

      for (const id of requiredControlIds) {
        const control = document.getElementById(id);
        expect(control).not.toBeNull();
        expect(control?.getAttribute('aria-required')).toBe('true');
        expect(control?.getAttribute('aria-invalid')).toBe('false');

        const label = document.querySelector(`label[for="${id}"]`);
        expect(label).not.toBeNull();
        const asterisk = label?.querySelector('span[aria-hidden="true"]');
        expect(asterisk?.textContent).toBe('*');
      }

      const typeGroup = screen.getByRole('radiogroup', { name: 'Transaction Type' });
      expect(typeGroup.getAttribute('aria-invalid')).toBe('false');
      expect(typeGroup.getAttribute('aria-describedby')).toBeNull();

      // Persistent format hints exist and are associated via aria-describedby
      const amountHint = document.getElementById('amount-hint');
      const dateHint = document.getElementById('date-hint');
      const academicYearHint = document.getElementById('academic_year-hint');

      expect(amountHint?.textContent).toMatch(/2 decimal places/i);
      expect(dateHint?.textContent).toContain('YYYY-MM-DD');
      expect(academicYearHint?.textContent).toContain('YYYY-YYYY');

      expect(screen.getByTestId('amount-input').getAttribute('aria-describedby')).toBe('amount-hint');
      expect(screen.getByTestId('date-input').getAttribute('aria-describedby')).toBe('date-hint');
      expect(screen.getByTestId('academic-year-input').getAttribute('aria-describedby')).toBe('academic_year-hint');
      expect(screen.getByTestId('description-input').getAttribute('aria-describedby')).toBeNull();
      expect(screen.getByTestId('category-input').getAttribute('aria-describedby')).toBeNull();
      expect(screen.getByTestId('semester-input').getAttribute('aria-describedby')).toBeNull();
    });

    it('wires deterministic error IDs, role=alert, aria-invalid, and composed aria-describedby on client validation failure', async () => {
      render(<EntryForm />);

      fireEvent.change(screen.getByTestId('date-input'), { target: { value: '' } });
      fireEvent.change(screen.getByTestId('academic-year-input'), { target: { value: 'invalid' } });
      fireEvent.click(screen.getByTestId('submit-form-button'));

      const errorDesc = await screen.findByTestId('error-description');
      const errorCat = await screen.findByTestId('error-category');
      const errorAmt = await screen.findByTestId('error-amount');
      const errorDate = await screen.findByTestId('error-date');
      const errorAy = await screen.findByTestId('error-academic-year');

      expect(errorDesc.id).toBe('error-description');
      expect(errorDesc.getAttribute('role')).toBe('alert');
      expect(errorCat.id).toBe('error-category');
      expect(errorCat.getAttribute('role')).toBe('alert');
      expect(errorAmt.id).toBe('error-amount');
      expect(errorAmt.getAttribute('role')).toBe('alert');
      expect(errorDate.id).toBe('error-date');
      expect(errorDate.getAttribute('role')).toBe('alert');
      expect(errorAy.id).toBe('error-academic_year');
      expect(errorAy.getAttribute('role')).toBe('alert');

      expect(screen.getByTestId('description-input').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('description-input').getAttribute('aria-describedby')).toBe('error-description');

      expect(screen.getByTestId('category-input').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('category-input').getAttribute('aria-describedby')).toBe('error-category');

      expect(screen.getByTestId('amount-input').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('amount-input').getAttribute('aria-describedby')).toBe('amount-hint error-amount');

      expect(screen.getByTestId('date-input').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('date-input').getAttribute('aria-describedby')).toBe('date-hint error-date');

      expect(screen.getByTestId('academic-year-input').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('academic-year-input').getAttribute('aria-describedby')).toBe('academic_year-hint error-academic_year');

      // Focus moves to the first invalid control in DOM order (description)
      expect(document.activeElement).toBe(screen.getByTestId('description-input'));
    });

    it('clears error ID and resets aria-invalid on edit while preserving persistent hint IDs', async () => {
      render(<EntryForm />);

      fireEvent.click(screen.getByTestId('submit-form-button'));

      await screen.findByTestId('error-description');
      await screen.findByTestId('error-amount');

      const descInput = screen.getByTestId('description-input');
      const amountInput = screen.getByTestId('amount-input');

      expect(descInput.getAttribute('aria-describedby')).toBe('error-description');
      expect(amountInput.getAttribute('aria-describedby')).toBe('amount-hint error-amount');

      // Edit description -> error cleared and aria-describedby removed
      fireEvent.change(descInput, { target: { value: 'Venue Rental' } });
      expect(screen.queryByTestId('error-description')).toBeNull();
      expect(descInput.getAttribute('aria-invalid')).toBe('false');
      expect(descInput.getAttribute('aria-describedby')).toBeNull();

      // Edit amount -> error cleared, persistent hint preserved
      fireEvent.change(amountInput, { target: { value: '250.00' } });
      expect(screen.queryByTestId('error-amount')).toBeNull();
      expect(amountInput.getAttribute('aria-invalid')).toBe('false');
      expect(amountInput.getAttribute('aria-describedby')).toBe('amount-hint');
    });

    it('focuses the first invalid field in DOM order on client validation failure', async () => {
      render(<EntryForm />);

      fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'Sound System' } });
      fireEvent.change(screen.getByTestId('category-input'), { target: { value: 'Events' } });
      fireEvent.change(screen.getByTestId('amount-input'), { target: { value: '0' } });
      fireEvent.change(screen.getByTestId('academic-year-input'), { target: { value: 'bad' } });

      fireEvent.click(screen.getByTestId('submit-form-button'));

      await screen.findByTestId('error-amount');
      expect(document.activeElement).toBe(screen.getByTestId('amount-input'));
    });

    it('focuses the first invalid field on server validation failure including active type radio button', async () => {
      (createEntry as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: 'Server validation failed.',
        validationErrors: {
          semester: ['Invalid semester.'],
          type: ['Invalid transaction type.'],
        },
      });

      render(<EntryForm />);

      // Select income so income radio is active
      fireEvent.click(screen.getByTestId('type-toggle-income'));
      fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'Ticket Sales' } });
      fireEvent.change(screen.getByTestId('category-input'), { target: { value: 'Events' } });
      fireEvent.change(screen.getByTestId('amount-input'), { target: { value: '500' } });

      fireEvent.click(screen.getByTestId('submit-form-button'));

      const errorType = await screen.findByTestId('error-type');
      const errorSemester = await screen.findByTestId('error-semester');

      expect(errorType.id).toBe('error-type');
      expect(errorType.getAttribute('role')).toBe('alert');
      expect(errorSemester.id).toBe('error-semester');
      expect(errorSemester.getAttribute('role')).toBe('alert');

      const typeGroup = screen.getByRole('radiogroup', { name: 'Transaction Type' });
      expect(typeGroup.getAttribute('aria-invalid')).toBe('true');
      expect(typeGroup.getAttribute('aria-describedby')).toBe('error-type');

      expect(screen.getByTestId('semester-input').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('semester-input').getAttribute('aria-describedby')).toBe('error-semester');

      // DOM order puts type before semester, so active income radio gets focus
      expect(document.activeElement).toBe(screen.getByTestId('type-toggle-income'));
    });

    it('fails safely without throwing when server validation returns an unknown field key', async () => {
      (createEntry as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: 'Validation failed on unknown field.',
        validationErrors: {
          nonexistent_field: ['Unexpected error'],
        },
      });

      render(<EntryForm />);

      fireEvent.change(screen.getByTestId('description-input'), { target: { value: 'Ticket Sales' } });
      fireEvent.change(screen.getByTestId('category-input'), { target: { value: 'Events' } });
      fireEvent.change(screen.getByTestId('amount-input'), { target: { value: '500' } });

      fireEvent.click(screen.getByTestId('submit-form-button'));

      const serverErr = await screen.findByTestId('form-server-error');
      expect(serverErr.getAttribute('role')).toBe('alert');
      expect(serverErr.textContent).toContain('Validation failed on unknown field.');
    });
  });
});
