import { z } from 'zod';

/**
 * BFF 캐시 키를 결정하는 3개 전역 필터 (최대 5 x 4 x 2 = 40개 키 상한 고정)
 */
export const PERIOD_PRESETS = ['7d', '14d', '30d', '90d', 'all'] as const;
export const REVISIT_DAYS_PRESETS = [1, 3, 7, 14] as const;

export type PeriodPreset = (typeof PERIOD_PRESETS)[number];
export type RevisitDaysPreset = (typeof REVISIT_DAYS_PRESETS)[number];

/**
 * URL 쿼리에 동기화하되 BFF 캐시 키에는 포함하지 않는 UI 표현 상태 (ADR 0002 / NAV-04)
 */
export const DASHBOARD_TABS = ['overview', 'retention', 'hypotheses'] as const;
export const KPI_IDS = ['KPI-01', 'KPI-02', 'KPI-03', 'KPI-04', 'KPI-05'] as const;
export const SERIES_BUCKETS = ['day', 'week'] as const;
export const FUNNEL_BASES = ['card', 'user'] as const;

export type DashboardTab = (typeof DASHBOARD_TABS)[number];
export type KpiId = (typeof KPI_IDS)[number];
export type SeriesBucket = (typeof SERIES_BUCKETS)[number];
export type FunnelBasis = (typeof FUNNEL_BASES)[number];

export const dashboardFilterSchema = z.object({
  period: z.enum(PERIOD_PRESETS).default('30d'),
  revisitDays: z.coerce
    .number()
    .refine(
      (value): value is RevisitDaysPreset =>
        (REVISIT_DAYS_PRESETS as readonly number[]).includes(value),
      'Unsupported revisitDays preset',
    )
    .default(7),
  excludeTest: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => (typeof value === 'boolean' ? value : value === 'true'))
    .default(true),
});

export const dashboardViewSchema = z.object({
  tab: z.enum(DASHBOARD_TABS).default('overview'),
  selectedKpi: z.enum(KPI_IDS).default('KPI-01'),
  bucket: z.enum(SERIES_BUCKETS).default('week'),
  funnelBasis: z.enum(FUNNEL_BASES).default('card'),
});

export type DashboardFilters = z.infer<typeof dashboardFilterSchema>;
export type DashboardViewState = z.infer<typeof dashboardViewSchema>;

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

function pickFirst(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseDashboardFilters(
  raw: Record<string, string | string[] | undefined>,
): DashboardFilters {
  const periodRes = z.enum(PERIOD_PRESETS).safeParse(pickFirst(raw.period));
  const revisitRes = z.coerce
    .number()
    .refine(
      (value): value is RevisitDaysPreset =>
        (REVISIT_DAYS_PRESETS as readonly number[]).includes(value),
    )
    .safeParse(pickFirst(raw.revisitDays));
  const excludeRaw = pickFirst(raw.excludeTest);
  const excludeTest =
    excludeRaw === 'false'
      ? false
      : excludeRaw === 'true'
        ? true
        : DEFAULT_DASHBOARD_FILTERS.excludeTest;

  return {
    period: periodRes.success ? periodRes.data : DEFAULT_DASHBOARD_FILTERS.period,
    revisitDays: revisitRes.success ? revisitRes.data : DEFAULT_DASHBOARD_FILTERS.revisitDays,
    excludeTest,
  };
}

export function parseDashboardView(
  raw: Record<string, string | string[] | undefined>,
): DashboardViewState {
  const tabRes = z.enum(DASHBOARD_TABS).safeParse(pickFirst(raw.tab));
  const kpiRes = z.enum(KPI_IDS).safeParse(pickFirst(raw.selectedKpi));
  const bucketRes = z.enum(SERIES_BUCKETS).safeParse(pickFirst(raw.bucket));
  const basisRes = z.enum(FUNNEL_BASES).safeParse(pickFirst(raw.funnelBasis));

  return {
    tab: tabRes.success ? tabRes.data : DEFAULT_DASHBOARD_VIEW.tab,
    selectedKpi: kpiRes.success ? kpiRes.data : DEFAULT_DASHBOARD_VIEW.selectedKpi,
    bucket: bucketRes.success ? bucketRes.data : DEFAULT_DASHBOARD_VIEW.bucket,
    funnelBasis: basisRes.success ? basisRes.data : DEFAULT_DASHBOARD_VIEW.funnelBasis,
  };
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
