/**
 * 클라이언트·서버 공용 조회 파라미터 상수 및 경량 화이트리스트 파서 (zod 미포함).
 * - 전역 BFF 캐시 키 필터 3종: period(5) x revisitDays(4) x excludeTest(2) = 최대 40개 키.
 * - UI 전용 상태 4종: tab, selectedKpi, bucket, funnelBasis (URL 동기화 전용, 캐시 키 제외).
 */

export const PERIOD_PRESETS = ['7d', '14d', '30d', '90d', 'all'] as const;
export const REVISIT_DAYS_PRESETS = [1, 3, 7, 14] as const;

export type PeriodPreset = (typeof PERIOD_PRESETS)[number];
export type RevisitDaysPreset = (typeof REVISIT_DAYS_PRESETS)[number];

export const DASHBOARD_TABS = ['overview', 'retention', 'hypotheses'] as const;
export const KPI_IDS = ['KPI-01', 'KPI-02', 'KPI-03', 'KPI-04', 'KPI-05'] as const;
export const SERIES_BUCKETS = ['day', 'week'] as const;
export const FUNNEL_BASES = ['card', 'user'] as const;

export type DashboardTab = (typeof DASHBOARD_TABS)[number];
export type KpiId = (typeof KPI_IDS)[number];
export type SeriesBucket = (typeof SERIES_BUCKETS)[number];
export type FunnelBasis = (typeof FUNNEL_BASES)[number];

export interface DashboardFilters {
  period: PeriodPreset;
  revisitDays: RevisitDaysPreset;
  excludeTest: boolean;
}

export interface DashboardViewState {
  tab: DashboardTab;
  selectedKpi: KpiId;
  bucket: SeriesBucket;
  funnelBasis: FunnelBasis;
}

export interface DashboardQueryState {
  filters: DashboardFilters;
  view: DashboardViewState;
}

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = {
  period: '30d',
  revisitDays: 7,
  excludeTest: true,
};

export const DEFAULT_DASHBOARD_VIEW: DashboardViewState = {
  tab: 'overview',
  selectedKpi: 'KPI-01',
  bucket: 'week',
  funnelBasis: 'card',
};

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  '7d': '7일',
  '14d': '14일',
  '30d': '30일',
  '90d': '90일',
  all: '전체',
};

export const PERIOD_FULL_LABELS: Record<PeriodPreset, string> = {
  '7d': '최근 7일',
  '14d': '최근 14일',
  '30d': '최근 30일',
  '90d': '최근 90일',
  all: '전체 기간',
};

function pickFirst(value: string | string[] | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

function parseEnum<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return raw !== undefined && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

function parseRevisitDays(raw: string | undefined): RevisitDaysPreset {
  if (raw === undefined || raw.trim() === '') return DEFAULT_DASHBOARD_FILTERS.revisitDays;
  const num = Number(raw);
  return (REVISIT_DAYS_PRESETS as readonly number[]).includes(num)
    ? (num as RevisitDaysPreset)
    : DEFAULT_DASHBOARD_FILTERS.revisitDays;
}

export function parseDashboardFilters(
  raw: Record<string, string | string[] | undefined>,
): DashboardFilters {
  const excludeRaw = pickFirst(raw.excludeTest);
  const excludeTest =
    excludeRaw === 'false'
      ? false
      : excludeRaw === 'true'
        ? true
        : DEFAULT_DASHBOARD_FILTERS.excludeTest;

  return {
    period: parseEnum(pickFirst(raw.period), PERIOD_PRESETS, DEFAULT_DASHBOARD_FILTERS.period),
    revisitDays: parseRevisitDays(pickFirst(raw.revisitDays)),
    excludeTest,
  };
}

export function parseDashboardView(
  raw: Record<string, string | string[] | undefined>,
): DashboardViewState {
  return {
    tab: parseEnum(pickFirst(raw.tab), DASHBOARD_TABS, DEFAULT_DASHBOARD_VIEW.tab),
    selectedKpi: parseEnum(
      pickFirst(raw.selectedKpi),
      KPI_IDS,
      DEFAULT_DASHBOARD_VIEW.selectedKpi,
    ),
    bucket: parseEnum(pickFirst(raw.bucket), SERIES_BUCKETS, DEFAULT_DASHBOARD_VIEW.bucket),
    funnelBasis: parseEnum(
      pickFirst(raw.funnelBasis),
      FUNNEL_BASES,
      DEFAULT_DASHBOARD_VIEW.funnelBasis,
    ),
  };
}

export function parseDashboardViewFromSearchParams(params: URLSearchParams): DashboardViewState {
  return parseDashboardView({
    tab: params.get('tab') ?? undefined,
    selectedKpi: params.get('selectedKpi') ?? undefined,
    bucket: params.get('bucket') ?? undefined,
    funnelBasis: params.get('funnelBasis') ?? undefined,
  });
}

export function parseDashboardQuery(
  raw: Record<string, string | string[] | undefined>,
): DashboardQueryState {
  return {
    filters: parseDashboardFilters(raw),
    view: parseDashboardView(raw),
  };
}

export function buildDashboardQueryString(
  filters: DashboardFilters,
  view: DashboardViewState,
): string {
  const params = new URLSearchParams();

  if (view.tab !== DEFAULT_DASHBOARD_VIEW.tab) {
    params.set('tab', view.tab);
  }
  if (filters.period !== DEFAULT_DASHBOARD_FILTERS.period) {
    params.set('period', filters.period);
  }
  if (filters.revisitDays !== DEFAULT_DASHBOARD_FILTERS.revisitDays) {
    params.set('revisitDays', String(filters.revisitDays));
  }
  if (filters.excludeTest !== DEFAULT_DASHBOARD_FILTERS.excludeTest) {
    params.set('excludeTest', String(filters.excludeTest));
  }
  if (view.selectedKpi !== DEFAULT_DASHBOARD_VIEW.selectedKpi) {
    params.set('selectedKpi', view.selectedKpi);
  }
  if (view.bucket !== DEFAULT_DASHBOARD_VIEW.bucket) {
    params.set('bucket', view.bucket);
  }
  if (view.funnelBasis !== DEFAULT_DASHBOARD_VIEW.funnelBasis) {
    params.set('funnelBasis', view.funnelBasis);
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : '/';
}
