import { describe, expect, it } from 'vitest';
import { parseAsOf, todayInIndia } from '@/lib/asof';
import { BOM, csvField, toCsv } from '@/lib/csv';
import { formatBalance, formatDate, formatMoney, parseRupees, rupeesPlain } from '@/lib/format';

describe('money formatting (R18)', () => {
  it('uses Indian digit grouping and two decimals', () => {
    expect(formatMoney(12345600)).toBe('₹1,23,456.00');
    expect(formatMoney(8850000)).toBe('₹88,500.00');
    expect(formatMoney(5)).toBe('₹0.05');
    expect(formatMoney(1234567890)).toBe('₹1,23,45,678.90');
  });
  it('balances carry Dr or Cr', () => {
    expect(formatBalance(7080000)).toBe('₹70,800.00 Dr');
    expect(formatBalance(-10000000)).toBe('₹1,00,000.00 Cr');
    expect(formatBalance(0)).toBe('₹0.00');
  });
  it('plain rupees for CSV and exact paise parsing', () => {
    expect(rupeesPlain(7080000)).toBe('70800.00');
    expect(rupeesPlain(5)).toBe('0.05');
    expect(rupeesPlain(-150)).toBe('-1.50');
    expect(parseRupees('1,23,456.5')).toBe(12345650);
    expect(parseRupees('₹ 88,500')).toBe(8850000);
    expect(parseRupees('0.1')).toBe(10);
    expect(parseRupees('1.005')).toBeNull();
    expect(parseRupees('-5')).toBeNull();
    expect(parseRupees('abc')).toBeNull();
    expect(parseRupees('')).toBeNull();
  });
});

describe('date formatting (R18)', () => {
  it('formats by splitting the string', () => {
    expect(formatDate('2026-08-31')).toBe('31-Aug-2026');
    expect(formatDate('2026-01-01')).toBe('01-Jan-2026');
    expect(formatDate(null)).toBe('—');
  });
});

describe('CSV', () => {
  it('quotes fields with commas, quotes or line breaks', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('Cost audit support, Q3')).toBe('"Cost audit support, Q3"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField(null)).toBe('');
    expect(csvField(12)).toBe('12');
  });
  it('starts with a BOM and ends lines with CRLF', () => {
    const s = toCsv([['a', 'b,c'], ['1', '2']]);
    expect(s.startsWith(BOM)).toBe(true);
    expect(s).toBe('﻿a,"b,c"\r\n1,2\r\n');
  });
});

describe('as-at date', () => {
  it('accepts a valid ?asof=', () => {
    expect(parseAsOf('2026-08-31')).toBe('2026-08-31');
    expect(parseAsOf(['2026-08-31', '2026-09-01'])).toBe('2026-08-31');
  });
  it('defaults to today in India, even when UTC is still on the previous day', () => {
    const lateUtc = new Date('2026-09-17T20:00:00Z'); // 01:30 on 18-Sep in India
    expect(todayInIndia(lateUtc)).toBe('2026-09-18');
    expect(parseAsOf(undefined, lateUtc)).toBe('2026-09-18');
    expect(parseAsOf('2026-02-30', lateUtc)).toBe('2026-09-18');
    expect(parseAsOf('garbage', lateUtc)).toBe('2026-09-18');
    expect(todayInIndia(new Date('2026-09-17T18:29:59Z'))).toBe('2026-09-17');
  });
});
