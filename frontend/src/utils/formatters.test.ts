import { describe, expect, it } from 'vitest';
import { formatCurrency, formatDuration, formatNumber, formatPercent } from './formatters';

describe('formatters', () => {
  describe('formatCurrency', () => {
    it('formats positive currency with sign when requested', () => {
      expect(formatCurrency(101.4, 'USD', true)).toBe('+$101.40');
    });

    it('formats negative currency correctly', () => {
      expect(formatCurrency(-68.86, 'USD', true)).toBe('-$68.86');
    });

    it('handles null and undefined gracefully', () => {
      expect(formatCurrency(null)).toBe('—');
      expect(formatCurrency(undefined)).toBe('—');
    });
  });

  describe('formatPercent', () => {
    it('formats percentage with 2 decimals', () => {
      expect(formatPercent(60.7407)).toBe('60.74%');
    });

    it('formats positive percentage with plus sign', () => {
      expect(formatPercent(15.5, 1, true)).toBe('+15.5%');
    });

    it('handles null gracefully', () => {
      expect(formatPercent(null)).toBe('—');
    });
  });

  describe('formatNumber', () => {
    it('formats standard decimal numbers', () => {
      expect(formatNumber(1.3288, 2)).toBe('1.33');
    });
  });

  describe('formatDuration', () => {
    it('formats seconds into readable strings', () => {
      expect(formatDuration(45)).toBe('45s');
      expect(formatDuration(125)).toBe('2m 5s');
      expect(formatDuration(3665)).toBe('1h 1m');
      expect(formatDuration(90000)).toBe('1d 1h');
    });
  });
});
