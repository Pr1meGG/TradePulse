import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  formatPercent,
  formatNumber,
  formatDuration,
  formatDateTime,
  formatPrice,
  formatCompactInr,
  zonedDayRange,
} from '../utils/formatters';

describe('Formatters utility functions', () => {
  describe('formatCurrency', () => {
    it('formats positive currency as INR en-IN with sign when showSign is true', () => {
      expect(formatCurrency(101.4, 'USD', true)).toBe('+₹101.40');
    });

    it('formats negative currency as INR en-IN with minus sign', () => {
      expect(formatCurrency(-68.86, 'USD', true)).toBe('-₹68.86');
      expect(formatCurrency(-68.86, 'USD', false)).toBe('-₹68.86');
    });

    it('formats zero currency as INR', () => {
      expect(formatCurrency(0, 'USD', true)).toBe('₹0.00');
    });

    it('handles null or undefined gracefully', () => {
      expect(formatCurrency(null, 'USD')).toBe('—');
      expect(formatCurrency(undefined, 'USD')).toBe('—');
    });

    it('forces INR en-IN grouping even when legacy currency codes are passed', () => {
      expect(formatCurrency(100, 'EUR', false)).toBe('₹100.00');
      expect(formatCurrency(1234567.89, 'USD', false)).toBe('₹12,34,567.89');
      expect(formatCurrency(-250000, 'EUR', true)).toBe('-₹2,50,000.00');
    });
  });

  describe('formatPercent', () => {
    it('formats percentage with decimal precision', () => {
      expect(formatPercent(60.7407, 1)).toBe('60.7%');
      expect(formatPercent(60.7407, 2)).toBe('60.74%');
    });

    it('handles null or undefined', () => {
      expect(formatPercent(null)).toBe('—');
      expect(formatPercent(undefined)).toBe('—');
    });
  });

  describe('formatNumber', () => {
    it('formats floating point numbers with en-IN grouping and decimals', () => {
      expect(formatNumber(1.3288, 2)).toBe('1.33');
      expect(formatNumber(135, 0)).toBe('135');
      expect(formatNumber(123456.789, 2)).toBe('1,23,456.79');
    });

    it('handles null or undefined', () => {
      expect(formatNumber(null)).toBe('—');
    });
  });

  describe('formatDuration', () => {
    it('formats seconds into days, hours, minutes, seconds', () => {
      expect(formatDuration(45)).toBe('45s');
      expect(formatDuration(125)).toBe('2m 5s');
      expect(formatDuration(3665)).toBe('1h 1m');
      expect(formatDuration(90000)).toBe('1d 1h');
    });

    it('handles 0 and negative durations', () => {
      expect(formatDuration(0)).toBe('< 1s');
      expect(formatDuration(-10)).toBe('—');
      expect(formatDuration(null as any)).toBe('—');
    });
  });

  describe('formatPrice', () => {
    it('formats forex and commodity prices cleanly', () => {
      expect(formatPrice(1982.5)).toBe('1,982.50');
      expect(formatPrice(1.08543)).toBe('1.08543');
    });

    it('handles null or undefined', () => {
      expect(formatPrice(null)).toBe('—');
    });
  });

  describe('formatDateTime', () => {
    it('formats ISO datetime strings', () => {
      const formatted = formatDateTime('2025-05-14T10:30:00Z');
      expect(formatted).toBeTruthy();
      expect(typeof formatted).toBe('string');
    });

    it('handles null or invalid date', () => {
      expect(formatDateTime(null)).toBe('—');
      expect(formatDateTime('invalid-date')).toBe('invalid-date');
    });
  });

  describe('formatCompactInr', () => {
    it('uses Indian units and keeps the sign', () => {
      expect(formatCompactInr(0)).toBe('₹0');
      expect(formatCompactInr(-950)).toBe('-₹950');
      expect(formatCompactInr(12500)).toBe('₹12.5k');
      expect(formatCompactInr(-250000)).toBe('-₹2.5L');
      expect(formatCompactInr(30000000)).toBe('₹3Cr');
    });
  });

  describe('zonedDayRange', () => {
    it('covers one calendar day in the book timezone', () => {
      expect(zonedDayRange('2026-12-18', 'Asia/Kolkata')).toEqual({
        start: '2026-12-17T18:30:00.000Z',
        end: '2026-12-18T18:29:59.999999Z',
      });
    });

    it('follows daylight saving changes, when a day has 23 or 25 hours', () => {
      expect(zonedDayRange('2026-03-08', 'America/New_York')).toEqual({
        start: '2026-03-08T05:00:00.000Z',
        end: '2026-03-09T03:59:59.999999Z',
      });
      expect(zonedDayRange('2026-11-01', 'America/New_York')).toEqual({
        start: '2026-11-01T04:00:00.000Z',
        end: '2026-11-02T04:59:59.999999Z',
      });
    });
  });
});
