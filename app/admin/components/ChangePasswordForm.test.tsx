import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ChangePasswordForm from './ChangePasswordForm';
import { changePassword } from '@/app/actions/auth';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

vi.mock('@/app/actions/auth', () => ({
  changePassword: vi.fn(),
}));

const mockChangePassword = vi.mocked(changePassword);

describe('ChangePasswordForm Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders with canonical Metro classes, ARIA attributes, and autocomplete tokens', () => {
    render(<ChangePasswordForm />);

    const newPasswordInput = screen.getByTestId('new-password-input');
    const confirmPasswordInput = screen.getByTestId('confirm-password-input');
    const form = newPasswordInput.closest('form')!;
    const heading = screen.getByRole('heading', { name: 'Change Password' });
    const newPasswordLabel = screen.getByText('New Password');
    const confirmPasswordLabel = screen.getByText('Confirm New Password');

    expect(form.hasAttribute('novalidate')).toBe(true);
    expect(form.className).toContain('bg-surface');
    expect(form.className).not.toContain('card');

    expect(heading.className).toContain('text-on-background');
    expect(heading.className).not.toContain('text-on-surface');

    for (const label of [newPasswordLabel, confirmPasswordLabel]) {
      expect(label.className).toContain('font-label-caps');
      expect(label.className).toContain('text-label-caps');
      expect(label.className).toContain('text-secondary');
      expect(label.className).toContain('uppercase');
      expect(label.className).toContain('tracking-label-caps');
      expect(label.className).not.toContain('font-title-sm');
      expect(label.className).not.toContain('text-title-sm');
      expect(label.className).not.toContain('text-on-surface');
    }

    for (const input of [newPasswordInput, confirmPasswordInput]) {
      expect(input.className).toContain('input-underline');
      expect(input.className).not.toContain('input-text');
      expect(input.className).not.toContain('input-underline-error');
      expect(input.hasAttribute('required')).toBe(true);
      expect(input.getAttribute('aria-required')).toBe('true');
      expect(input.getAttribute('autocomplete')).toBe('new-password');
      expect(input.getAttribute('aria-invalid')).toBe('false');
    }
  });

  it('sets aria-invalid, role="alert", error styles, and focuses newPassword on client validation failure', async () => {
    render(<ChangePasswordForm />);

    const newPasswordInput = screen.getByTestId('new-password-input');
    const confirmPasswordInput = screen.getByTestId('confirm-password-input');
    const form = newPasswordInput.closest('form')!;

    fireEvent.submit(form);

    await waitFor(() => {
      expect(newPasswordInput.getAttribute('aria-invalid')).toBe('true');
      expect(confirmPasswordInput.getAttribute('aria-invalid')).toBe('true');
      expect(newPasswordInput.className).toContain('input-underline-error');
      expect(confirmPasswordInput.className).toContain('input-underline-error');
      expect(document.activeElement).toBe(newPasswordInput);
    });

    const alerts = screen.getAllByRole('alert');
    expect(alerts.length).toBe(2);
    expect(alerts[0].id).toBe('newPassword-error');
    expect(alerts[1].id).toBe('confirmPassword-error');
    expect(newPasswordInput.getAttribute('aria-describedby')).toBe('newPassword-error');
    expect(confirmPasswordInput.getAttribute('aria-describedby')).toBe('confirmPassword-error');
    expect(mockChangePassword).not.toHaveBeenCalled();

    // Typing into newPassword clears its error state and error class
    fireEvent.change(newPasswordInput, { target: { value: 'validpass123' } });

    expect(newPasswordInput.getAttribute('aria-invalid')).toBe('false');
    expect(newPasswordInput.className).not.toContain('input-underline-error');
    expect(newPasswordInput.getAttribute('aria-describedby')).toBeNull();
  });

  it('focuses confirmPassword when only confirmPassword fails client validation', async () => {
    render(<ChangePasswordForm />);

    const newPasswordInput = screen.getByTestId('new-password-input');
    const confirmPasswordInput = screen.getByTestId('confirm-password-input');
    const form = newPasswordInput.closest('form')!;

    fireEvent.change(newPasswordInput, { target: { value: 'validpass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'mismatch123' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(newPasswordInput.getAttribute('aria-invalid')).toBe('false');
      expect(confirmPasswordInput.getAttribute('aria-invalid')).toBe('true');
      expect(confirmPasswordInput.className).toContain('input-underline-error');
      expect(document.activeElement).toBe(confirmPasswordInput);
    });

    expect(screen.getByRole('alert').textContent).toContain('Passwords do not match');
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('focuses confirmPassword when server validation returns only a confirmPassword error', async () => {
    mockChangePassword.mockResolvedValue({
      success: false,
      error: 'Validation failed',
      validationErrors: {
        confirmPassword: ['Passwords do not match on server'],
      },
    });

    render(<ChangePasswordForm />);

    const newPasswordInput = screen.getByTestId('new-password-input');
    const confirmPasswordInput = screen.getByTestId('confirm-password-input');
    const form = newPasswordInput.closest('form')!;

    fireEvent.change(newPasswordInput, { target: { value: 'validpass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'validpass123' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(mockChangePassword).toHaveBeenCalledWith({
        newPassword: 'validpass123',
        confirmPassword: 'validpass123',
      });
      expect(confirmPasswordInput.getAttribute('aria-invalid')).toBe('true');
      expect(confirmPasswordInput.className).toContain('input-underline-error');
      expect(document.activeElement).toBe(confirmPasswordInput);
    });

    expect(screen.getByText('Passwords do not match on server').getAttribute('role')).toBe('alert');
  });

  it('renders success banner with Metro income border tokens on successful submit', async () => {
    mockChangePassword.mockResolvedValue({
      success: true,
      data: { message: 'Password updated successfully' },
    });

    render(<ChangePasswordForm />);

    const newPasswordInput = screen.getByTestId('new-password-input');
    const confirmPasswordInput = screen.getByTestId('confirm-password-input');
    const form = newPasswordInput.closest('form')!;

    fireEvent.change(newPasswordInput, { target: { value: 'validpass123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'validpass123' } });
    fireEvent.submit(form);

    await waitFor(() => {
      const statusBanner = screen.getByRole('status');
      expect(statusBanner.className).toContain('border-l-4');
      expect(statusBanner.className).toContain('border-income');
      expect(statusBanner.className).toContain('text-income');
      expect(statusBanner.className).not.toContain('rounded-container');
      expect(statusBanner.className).not.toContain('border-success');
      expect(statusBanner.className).not.toContain('text-success');
    });
  });
});
