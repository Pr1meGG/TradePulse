import { afterEach, describe, expect, it } from 'vitest';
import { formatCurrency, formatDay, formatDuration, formatTime, fromClockInput, setBookTimezone, toClockInput, formatNumber, formatPercent } from './formatters';

describe('formatters', () => {
  describe('formatCurrency', () => {
    it('formats positive INR currency in en-IN even for legacy currency arguments', () => {
      expect(formatCurrency(101.4, 'USD', true)).toBe('+₹101.40');
      expect(formatCurrency(1234567.89, 'USD', true)).toBe('+₹12,34,567.89');
    });

    it('formats negative INR currency correctly', () => {
      expect(formatCurrency(-68.86, 'USD', true)).toBe('-₹68.86');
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
    it('formats decimal numbers with en-IN grouping', () => {
      expect(formatNumber(1.3288, 2)).toBe('1.33');
      expect(formatNumber(123456.789, 2)).toBe('1,23,456.79');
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

  describe('the book timezone', () => {
    afterEach(() => setBookTimezone(undefined));

    it('shows a trade on the day its book does', () => {
      setBookTimezone('America/New_York');
      expect(formatDay('2025-06-18T02:00:00Z')).toBe('17 Jun');
      expect(formatTime('2025-06-18T02:00:00Z')).toBe('22:00');
      setBookTimezone('Pacific/Auckland');
      expect(formatDay('2025-06-18')).toBe('18 Jun');
    });

    it.each(['Asia/Kolkata', 'America/New_York', 'UTC'])('edits a time in %s without moving it', (zone) => {
      setBookTimezone(zone);
      const at = '2025-06-18T18:30:00.000Z';
      expect(fromClockInput(toClockInput(at))).toBe(at);
    });

    it('survives a timezone the browser does not know', () => {
      setBookTimezone('Not/AZone');
      expect(formatDay('2025-06-18T02:00:00Z')).toBe('18 Jun');
    });
  });
});
