import { describe, it, expect, vi } from 'vitest';
import { formatCentavos } from './currency';

describe('formatCentavos', () => {
  it('formats positive centavo amounts with peso symbol and grouping', () => {
    expect(formatCentavos(5)).toBe('₱0.05');
    expect(formatCentavos(10000)).toBe('₱100.00');
    expect(formatCentavos(123456)).toBe('₱1,234.56');
    expect(formatCentavos(100000000)).toBe('₱1,000,000.00');
  });

  it('formats negative centavo amounts with a leading minus sign', () => {
    expect(formatCentavos(-5)).toBe('-₱0.05');
    expect(formatCentavos(-10000)).toBe('-₱100.00');
    expect(formatCentavos(-123456)).toBe('-₱1,234.56');
  });

  it('formats zero and normalizes negative zero', () => {
    expect(formatCentavos(0)).toBe('₱0.00');
    expect(formatCentavos(-0)).toBe('₱0.00');
  });

  it('adds explicit + or - prefixes when opts.sign is true', () => {
    expect(formatCentavos(150000, { sign: true })).toBe('+₱1,500.00');
    expect(formatCentavos(-50000, { sign: true })).toBe('-₱500.00');
    expect(formatCentavos(0, { sign: true })).toBe('+₱0.00');
    expect(formatCentavos(-0, { sign: true })).toBe('+₱0.00');
    expect(formatCentavos(150000, { sign: false })).toBe('₱1,500.00');
  });

  it('uses cached Intl.NumberFormat instead of per-call toLocaleString', () => {
    const spy = vi.spyOn(Number.prototype, 'toLocaleString');
    try {
      expect(formatCentavos(123456)).toBe('₱1,234.56');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
