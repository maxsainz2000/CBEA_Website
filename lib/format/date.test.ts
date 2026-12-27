import { describe, it, expect, vi } from 'vitest';
import { formatISODate } from './date';

describe('formatISODate', () => {
  it('formats valid ISO date strings in UTC', () => {
    expect(formatISODate('2026-01-15')).toBe('Jan 15, 2026');
    expect(formatISODate('2025-12-31')).toBe('Dec 31, 2025');
    expect(formatISODate('2024-02-29')).toBe('Feb 29, 2024');
  });

  it('formats full ISO timestamps using UTC without local date shifts', () => {
    expect(formatISODate('2026-01-15T00:00:00Z')).toBe('Jan 15, 2026');
    expect(formatISODate('2026-01-15T23:59:59Z')).toBe('Jan 15, 2026');
  });

  it('returns the raw string for invalid date inputs', () => {
    expect(formatISODate('not-a-date')).toBe('not-a-date');
    expect(formatISODate('')).toBe('');
    expect(formatISODate('2026-99-99')).toBe('2026-99-99');
  });

  it('returns the raw string when formatting throws an error', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      Intl.DateTimeFormat.prototype,
      'format'
    );
    Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', {
      configurable: true,
      get() {
        return () => {
          throw new RangeError('Invalid time value');
        };
      },
    });
    try {
      expect(formatISODate('2026-01-15')).toBe('2026-01-15');
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(
          Intl.DateTimeFormat.prototype,
          'format',
          originalDescriptor
        );
      }
    }
  });

  it('uses cached Intl.DateTimeFormat instead of per-call toLocaleDateString', () => {
    const spy = vi.spyOn(Date.prototype, 'toLocaleDateString');
    try {
      expect(formatISODate('2026-01-15')).toBe('Jan 15, 2026');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
