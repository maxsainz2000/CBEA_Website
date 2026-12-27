import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import ErrorBanner from './ErrorBanner';

describe('ErrorBanner Component', () => {
  it('renders the error message with role="alert" for assertive screen reader announcement', () => {
    render(<ErrorBanner message="We couldn't load budget data." />);

    const alert = screen.getByRole('alert');
    expect(alert).toBeDefined();
    expect(alert.getAttribute('data-testid')).toBe('error-banner');
    expect(alert.textContent).toBe("We couldn't load budget data.");
  });
});
