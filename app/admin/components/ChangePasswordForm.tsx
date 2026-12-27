'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { changePassword } from '@/app/actions/auth';
import { ChangePasswordSchema } from '@/lib/types';
import ErrorBanner from '@/app/components/ErrorBanner';

export default function ChangePasswordForm() {
  const router = useRouter();
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const pendingFocusRef = useRef<'newPassword' | 'confirmPassword' | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const scheduleFocusFirstInvalidField = (errors: Record<string, string>) => {
    if (errors.newPassword) {
      pendingFocusRef.current = 'newPassword';
    } else if (errors.confirmPassword) {
      pendingFocusRef.current = 'confirmPassword';
    } else {
      pendingFocusRef.current = null;
    }
  };

  useEffect(() => {
    if (!isSubmitting && pendingFocusRef.current) {
      const target = pendingFocusRef.current;
      pendingFocusRef.current = null;
      if (target === 'newPassword') {
        newPasswordRef.current?.focus();
      } else if (target === 'confirmPassword') {
        confirmPasswordRef.current?.focus();
      }
    }
  }, [isSubmitting, validationErrors]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSuccessMessage(null);
    setValidationErrors({});
    pendingFocusRef.current = null;

    const clientValidation = ChangePasswordSchema.safeParse({
      newPassword,
      confirmPassword,
    });

    if (!clientValidation.success) {
      const fieldErrors: Record<string, string> = {};
      clientValidation.error.issues.forEach((issue) => {
        const fieldName = issue.path[0] as string;
        if (fieldName && !fieldErrors[fieldName]) {
          fieldErrors[fieldName] = issue.message;
        }
      });
      scheduleFocusFirstInvalidField(fieldErrors);
      setValidationErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await changePassword({ newPassword, confirmPassword });
      if (!response.success) {
        setServerError(response.error);
        if (response.validationErrors) {
          const map: Record<string, string> = {};
          for (const [k, v] of Object.entries(response.validationErrors)) {
            if (v && v.length > 0) map[k] = v[0];
          }
          scheduleFocusFirstInvalidField(map);
          setValidationErrors(map);
        }
      } else {
        setSuccessMessage('Password changed successfully! You will use this password on your next login.');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch {
      setServerError('An unexpected error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="bg-surface max-w-md w-full mx-auto p-lg flex flex-col gap-md">
      <h2 className="font-headline-md text-headline-md text-on-background">Change Password</h2>

      {serverError && <ErrorBanner message={serverError} />}

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="p-md border-l-4 border-income text-income bg-surface flex items-center gap-sm text-body-sm font-medium"
        >
          <span>✓</span> {successMessage}
        </div>
      )}

      <div className="flex flex-col gap-xs">
        <label htmlFor="newPassword" className="font-label-caps text-label-caps text-secondary uppercase tracking-label-caps">
          New Password
        </label>
        <input
          ref={newPasswordRef}
          id="newPassword"
          name="newPassword"
          type="password"
          data-testid="new-password-input"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            if (validationErrors.newPassword) {
              setValidationErrors((prev) => ({ ...prev, newPassword: '' }));
            }
          }}
          disabled={isSubmitting}
          required
          aria-required="true"
          autoComplete="new-password"
          aria-invalid={Boolean(validationErrors.newPassword)}
          className={validationErrors.newPassword ? 'input-underline input-underline-error' : 'input-underline'}
          placeholder="At least 8 characters"
          aria-describedby={validationErrors.newPassword ? 'newPassword-error' : undefined}
        />
        {validationErrors.newPassword && (
          <p id="newPassword-error" role="alert" className="font-body-sm text-body-sm text-error">
            {validationErrors.newPassword}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-xs">
        <label htmlFor="confirmPassword" className="font-label-caps text-label-caps text-secondary uppercase tracking-label-caps">
          Confirm New Password
        </label>
        <input
          ref={confirmPasswordRef}
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          data-testid="confirm-password-input"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (validationErrors.confirmPassword) {
              setValidationErrors((prev) => ({ ...prev, confirmPassword: '' }));
            }
          }}
          disabled={isSubmitting}
          required
          aria-required="true"
          autoComplete="new-password"
          aria-invalid={Boolean(validationErrors.confirmPassword)}
          className={validationErrors.confirmPassword ? 'input-underline input-underline-error' : 'input-underline'}
          placeholder="Re-enter new password"
          aria-describedby={validationErrors.confirmPassword ? 'confirmPassword-error' : undefined}
        />
        {validationErrors.confirmPassword && (
          <p id="confirmPassword-error" role="alert" className="font-body-sm text-body-sm text-error">
            {validationErrors.confirmPassword}
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-sm pt-sm">
        <button
          type="button"
          onClick={() => router.push('/admin')}
          disabled={isSubmitting}
          className="btn-ghost"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary"
          data-testid="change-password-submit"
        >
          {isSubmitting ? 'Updating...' : 'Update Password'}
        </button>
      </div>
    </form>
  );
}
