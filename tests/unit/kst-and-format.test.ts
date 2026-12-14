import { describe, expect, it } from 'vitest';
import {
  buildPeriodWindow,
  enumerateKstDates,
  formatHeaderDateRange,
  formatKstTimestamp,
  formatLatencyMinutes,
  formatShortRangeLabel,
  getIsoWeekStartKst,
  toKstDateString,
} from '@/lib/analytics/kst';
import { computeNiceBarAxis, formatPct } from '@/lib/format';

describe('KST date & ISO week utilities', () => {
  it('includes both endpoints and prints both years across New Year', () => {
    expect(enumerateKstDates('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01']);
    expect(formatHeaderDateRange('2026-12-31', '2027-01-01')).toBe('2026.12.31 – 2027.01.01');
  });

  it('converts UTC timestamps accurately to Asia/Seoul across midnight boundary', () => {
    // 2026-12-12T15:05:00Z === 2026-12-13 00:05 KST
    const justAfterKstMidnight = new Date('2026-12-12T15:05:00Z');
    expect(toKstDateString(justAfterKstMidnight)).toBe('2026-12-13');
    expect(formatKstTimestamp(justAfterKstMidnight)).toBe('2026.12.13 00:05');

    // 2026-12-13 is Sunday -> ISO week starts on Monday 2026-12-07
    expect(getIsoWeekStartKst('2026-12-13')).toBe('2026-12-07');
    // 2026-12-14 is Monday -> ISO week starts on Monday 2026-12-14
    expect(getIsoWeekStartKst('2026-12-14')).toBe('2026-12-14');
  });

  it('builds inclusive period windows where 7d start is always strictly later than now - 7d', () => {
    const now = new Date('2026-12-13T14:32:00+09:00');
    const win7 = buildPeriodWindow('7d', now);
    expect(win7.periodStartDateKst).toBe('2026-12-07');
    expect(win7.periodStartUtc!.getTime()).toBeGreaterThan(now.getTime() - 7 * 86_400_000);

    const win30 = buildPeriodWindow('30d', now);
    expect(win30.periodStartDateKst).toBe('2026-11-14');
    expect(formatHeaderDateRange(win30.periodStartDateKst!, win30.todayKst)).toBe(
      '2026.11.14 – 12.13',
    );
  });

  it('formats short date ranges and latency durations cleanly', () => {
    expect(formatShortRangeLabel('2026-12-01', '2026-12-07')).toBe('12.01–07');
    expect(formatShortRangeLabel('2026-11-30', '2026-12-06')).toBe('11.30–12.06');
    expect(formatShortRangeLabel('2026-12-08', '2026-12-08')).toBe('12.08');
    expect(formatLatencyMinutes(null)).toBeNull();
    expect(formatLatencyMinutes(45)).toBe('45분');
    expect(formatLatencyMinutes(180)).toBe('3시간');
    expect(formatLatencyMinutes(260)).toBe('4시간 20분');
    expect(formatLatencyMinutes(54 * 60)).toBe('2일 6시간');
  });
});

it('distinguishes a real zero percent from an undefined rate', () => {
  expect(formatPct(0)).toBe('0.0%');
  expect(formatPct(null)).toBe('—');
});

describe('computeNiceBarAxis (D3 integer-step regression guard)', () => {
  it('always produces strictly ascending unique integer ticks covering peak', () => {
    for (const peak of [0, 1, 2, 3, 7, 15, 138, 756]) {
      for (const segments of [3, 4]) {
        const axis = computeNiceBarAxis([peak], segments);
        expect(axis.max).toBeGreaterThanOrEqual(peak);
        expect(axis.ticks[0]).toBe(0);
        expect(axis.ticks[axis.ticks.length - 1]).toBe(axis.max);
        expect(new Set(axis.ticks).size).toBe(axis.ticks.length);
        for (let i = 1; i < axis.ticks.length; i += 1) {
          expect(Number.isInteger(axis.ticks[i])).toBe(true);
          expect(axis.ticks[i]).toBeGreaterThan(axis.ticks[i - 1]);
        }
      }
    }
  });
});
