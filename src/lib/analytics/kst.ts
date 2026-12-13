import type { PeriodPreset } from '@/lib/filter-params';

/**
 * 한국 표준시(Asia/Seoul, UTC+09:00, 서머타임 없음) 기준 날짜·ISO 주간 계산 유틸리티.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatKstTimestamp(date: Date): string {
  const shifted = new Date(date.getTime() + KST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = pad2(shifted.getUTCMonth() + 1);
  const d = pad2(shifted.getUTCDate());
  const hh = pad2(shifted.getUTCHours());
  const mm = pad2(shifted.getUTCMinutes());
  return `${y}.${m}.${d} ${hh}:${mm}`;
}

/** Date -> KST YYYY-MM-DD */
export function toKstDateString(date: Date): string {
  const shifted = new Date(date.getTime() + KST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = pad2(shifted.getUTCMonth() + 1);
  const d = pad2(shifted.getUTCDate());
  return `${y}-${m}-${d}`;
}

/** KST YYYY-MM-DD 00:00:00+09:00 -> UTC Date */
export function kstDateStartToUtc(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00+09:00`);
}

export function addKstDays(dateStr: string, deltaDays: number): string {
  const utc = kstDateStartToUtc(dateStr);
  return toKstDateString(new Date(utc.getTime() + deltaDays * DAY_MS));
}

export function diffKstDays(startDateStr: string, endDateStr: string): number {
  const start = kstDateStartToUtc(startDateStr).getTime();
  const end = kstDateStartToUtc(endDateStr).getTime();
  return Math.round((end - start) / DAY_MS);
}

/** KST YYYY-MM-DD 가 속한 ISO 주(월요일 시작)의 월요일 날짜(YYYY-MM-DD) */
export function getIsoWeekStartKst(dateStr: string): string {
  const utc = kstDateStartToUtc(dateStr);
  const shifted = new Date(utc.getTime() + KST_OFFSET_MS);
  const dow = shifted.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addKstDays(dateStr, offsetToMonday);
}

/** 예: ("2026-12-01", "2026-12-07") -> "12.01–07", ("2026-11-30", "2026-12-06") -> "11.30–12.06" */
export function formatShortRangeLabel(startDateStr: string, endDateStr: string): string {
  const [, sm, sd] = startDateStr.split('-');
  const [, em, ed] = endDateStr.split('-');
  if (startDateStr === endDateStr) {
    return `${sm}.${sd}`;
  }
  if (sm === em) {
    return `${sm}.${sd}–${ed}`;
  }
  return `${sm}.${sd}–${em}.${ed}`;
}

/** 예: ("2026-11-14", "2026-12-13") -> "2026.11.14 – 12.13" (연도 다르면 양쪽 연도 표기) */
export function formatHeaderDateRange(startDateStr: string, endDateStr: string): string {
  const [sy, sm, sd] = startDateStr.split('-');
  const [ey, em, ed] = endDateStr.split('-');
  if (sy === ey) {
    return `${sy}.${sm}.${sd} – ${em}.${ed}`;
  }
  return `${sy}.${sm}.${sd} – ${ey}.${em}.${ed}`;
}

/** 예: "2026-12-01" -> "12.01" */
export function formatMonthDay(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${m}.${d}`;
}

export function enumerateKstDates(startDateStr: string, endDateStr: string): string[] {
  if (startDateStr > endDateStr) return [];
  const days = diffKstDays(startDateStr, endDateStr);
  const result: string[] = [];
  for (let i = 0; i <= days; i += 1) {
    result.push(addKstDays(startDateStr, i));
  }
  return result;
}

export function enumerateIsoWeekStarts(startDateStr: string, endDateStr: string): string[] {
  if (startDateStr > endDateStr) return [];
  const firstWeek = getIsoWeekStartKst(startDateStr);
  const lastWeek = getIsoWeekStartKst(endDateStr);
  const result: string[] = [];
  let current = firstWeek;
  while (current <= lastWeek) {
    result.push(current);
    current = addKstDays(current, 7);
  }
  return result;
}

export function clipWeekRangeLabel(
  weekStart: string,
  minDate: string | null,
  maxDate: string,
): string {
  const weekEnd = addKstDays(weekStart, 6);
  const start = minDate && minDate > weekStart ? minDate : weekStart;
  const end = maxDate < weekEnd ? maxDate : weekEnd;
  return formatShortRangeLabel(start, end);
}

export function formatLatencyMinutes(minutes: number | null): string | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return null;
  const rounded = Math.round(minutes);
  if (rounded < 60) {
    return `${rounded}분`;
  }
  const totalHours = Math.floor(rounded / 60);
  const remMinutes = rounded % 60;
  if (totalHours < 24) {
    return remMinutes > 0 ? `${totalHours}시간 ${remMinutes}분` : `${totalHours}시간`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}일 ${remHours}시간` : `${days}일`;
}

export interface PeriodWindow {
  period: PeriodPreset;
  now: Date;
  todayKst: string;
  thisWeekStartKst: string;
  lastWeekStartKst: string;
  /** period === 'all' 이면 null */
  periodStartDateKst: string | null;
  /** period === 'all' 이면 null */
  periodStartUtc: Date | null;
  /** period === 'all' 이면 null */
  previousStartUtc: Date | null;
  fixedDays: number | null;
  prevLabel: string | null;
}

const FIXED_PERIOD_META: Record<
  Exclude<PeriodPreset, 'all'>,
  { days: number; prevLabel: string }
> = {
  '7d': { days: 7, prevLabel: '직전 7일' },
  '14d': { days: 14, prevLabel: '직전 14일' },
  '30d': { days: 30, prevLabel: '직전 30일' },
  '90d': { days: 90, prevLabel: '직전 90일' },
};

export function buildPeriodWindow(period: PeriodPreset, now: Date): PeriodWindow {
  const todayKst = toKstDateString(now);
  const thisWeekStartKst = getIsoWeekStartKst(todayKst);
  const lastWeekStartKst = addKstDays(thisWeekStartKst, -7);

  if (period === 'all') {
    return {
      period,
      now,
      todayKst,
      thisWeekStartKst,
      lastWeekStartKst,
      periodStartDateKst: null,
      periodStartUtc: null,
      previousStartUtc: null,
      fixedDays: null,
      prevLabel: null,
    };
  }

  const meta = FIXED_PERIOD_META[period];
  const periodStartDateKst = addKstDays(todayKst, -(meta.days - 1));
  const previousStartDateKst = addKstDays(periodStartDateKst, -meta.days);

  return {
    period,
    now,
    todayKst,
    thisWeekStartKst,
    lastWeekStartKst,
    periodStartDateKst,
    periodStartUtc: kstDateStartToUtc(periodStartDateKst),
    previousStartUtc: kstDateStartToUtc(previousStartDateKst),
    fixedDays: meta.days,
    prevLabel: meta.prevLabel,
  };
}
