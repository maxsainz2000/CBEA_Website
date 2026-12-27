import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LoginLayout, { metadata } from './layout';

describe('LoginLayout', () => {
  it('exports route metadata with Officer Sign In title', () => {
    expect(metadata.title).toBe('Officer Sign In');
  });

  it('renders children directly', () => {
    render(
      <LoginLayout>
        <div>Login Content</div>
      </LoginLayout>
    );

    expect(screen.getByText('Login Content')).toBeDefined();
  });
});
