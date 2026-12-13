import type { DashboardFilters } from '@/lib/filters';

/**
 * 27개 논리 데이터 모델 TypeScript 계약 (docs/ui-data-mapping.md 1:1 대응)
 */

// 1. ops.freshness (F-01)
export interface FreshnessMeta {
  generatedAtKst: string; // 예: "2026.12.13 14:32"
  dateRangeLabel: string; // 예: "2026.11.14 – 12.13"
  periodDays: number; // 7 | 14 | 30 | 90 | 전체 경과일
  dataSource: 'mock' | 'supabase';
}

// 2~5. KPI-01: signup.snapshot, signup.new-period, signup.series, signup.channels
export interface SignupSnapshot {
  activeCount: number;
  withdrawnCount: number;
  totalCount: number;
  withdrawnSharePct: number | null; // totalCount === 0 이면 null
}

export interface SignupNewPeriod {
  currentCount: number;
  previousCount: number | null; // period === 'all' 이면 null (Q6)
  deltaPct: number | null; // previousCount === null 또는 0 이면 null
  comparisonLabel: string; // 예: "직전 30일 150명 대비 +24.0%" 또는 "비교 기간 없음"
}

export interface SignupSeriesPoint {
  bucketKey: string;
  label: string; // 예: "11.14–16" 또는 "12.01"
  activeCumulativeProxy: number; // 현재 활성 가입자의 가입 시점별 누적 (Q4)
  newSignups: number;
}

export interface SignupChannelRow {
  provider: 'KAKAO' | 'NAVER' | 'APPLE' | 'EMAIL';
  label: string;
  count: number;
  sharePct: number | null;
}

// 6~8. KPI-02: save.weekly, save.period-average, save.weekly-active-user-average
export interface SaveWeeklyRow {
  weekStart: string; // ISO YYYY-MM-DD (오름차순 정렬 키; 표 표시 시 최신순 반전)
  rangeLabel: string; // 예: "12.01–07"
  badge: 'this-week' | 'last-week' | null;
  isCompleteWeek: boolean;
  totalSavedCards: number;
  activeSavers: number;
  avgPerSaver: number | null; // activeSavers === 0 이면 null
}

export interface SavePeriodAverage {
  totalSavedCards: number;
  equivalentWeeks: number; // 조회 일수 / 7 (Q6 ③-X)
  weeklyEquivalentAverage: number | null; // equivalentWeeks === 0 이면 null
}

export interface SaveWeeklyActiveUserAverage {
  weekLabel: string;
  totalSavedCards: number;
  activeUserBase: number;
  avgPerActiveUser: number | null; // activeUserBase === 0 이면 null
}

// 9~10. KPI-03: retention.summary, retention.first-save-week
export interface RetentionSummary {
  matureUserCount: number;
  returnedUserCount: number;
  returnRatePct: number | null; // matureUserCount === 0 이면 null (Q1/Q8)
  emptyReason: string | null;
}

export interface RetentionFirstSaveWeekRow {
  weekStart: string;
  rangeLabel: string;
  isMatured: boolean;
  matureUserCount: number;
  returnedUserCount: number;
  returnRatePct: number | null;
}

// 11~12. KPI-04: product-revisit.rate, product-revisit.events
export interface ProductRevisitRate {
  revisitDays: number;
  matureCardCount: number;
  revisitedCardCount: number;
  cardRatePct: number | null; // matureCardCount === 0 이면 null (Q1/Q8)
  matureUserCount: number;
  revisitedUserCount: number;
  userRatePct: number | null;
  emptyReason: string | null;
}

export interface ProductRevisitEventPoint {
  weekStart: string;
  rangeLabel: string;
  eventCount: number;
}

// 13~15. KPI-05: original-open.rate, original-open.first-latency, original-open.series
export interface OriginalOpenRate {
  savedCardCount: number;
  openedCardCount: number;
  cardCtrPct: number | null;
  savedUserCount: number;
  openedUserCount: number;
  userConversionPct: number | null;
}

export interface OriginalOpenFirstLatency {
  medianMinutes: number | null;
  formattedLabel: string | null; // 예: "2일 6시간"
}

export interface OriginalOpenSeriesRow {
  weekStart: string;
  rangeLabel: string;
  badge: 'this-week' | 'last-week' | null;
  eventCount: number;
  uniqueUsers: number;
}

// 16~17. F-03: action-mix.by-category, action-segment.by-type
export type ActionCategoryKey = 'ARCHIVE' | 'EXPLORE' | 'SHOPPING' | 'CURATE';

export interface ActionMixCategoryRow {
  category: ActionCategoryKey;
  label: string;
  colorVar: string;
  periodCount: number;
  periodSharePct: number | null;
  periodUniqueUsers: number;
  after7dCount: number;
  after7dSharePct: number | null;
}

export interface ActionMixData {
  periodTotalEvents: number;
  after7dTotalEvents: number;
  categories: readonly ActionMixCategoryRow[];
}

export type ActionSegmentKey = 'ONE_OFF' | 'SHOPPER' | 'CURATOR' | 'COLLECTOR';

export interface ActionSegmentRow {
  segment: ActionSegmentKey;
  label: string;
  ruleDescription: string;
  colorVar: string;
  userCount: number;
  sharePct: number | null;
  avgSavedCards: number | null;
}

export interface ActionSegmentData {
  matureUserCount: number;
  emptyReason: string | null;
  segments: readonly ActionSegmentRow[];
}

// 18~19. HYP-01: multi-mall.summary, multi-mall.distribution
export interface MultiMallSummary {
  eligibleUserCount: number; // 2건 이상 저장 고유 유저 수
  twoPlusUserCount: number;
  twoPlusRatePct: number | null;
  threePlusUserCount: number;
  threePlusRatePct: number | null;
  avgMallCount: number | null;
}

export interface MultiMallDistributionRow {
  bucketLabel: '1곳' | '2곳' | '3곳' | '4곳+';
  userCount: number;
  sharePct: number | null;
}

// 20~23. HYP-02: mall.performance, capture-source.share, capture-source.weekly, mall.unsupported-domain-ranking
export interface MallPerformanceRow {
  mallGroup: '무신사' | '지그재그' | '에이블리' | '기타(미지원)';
  savedCards: number;
  revisitEvents: number;
  originalOpenEvents: number;
  originalOpenCtrPct: number | null;
}

export interface CaptureSourceShare {
  clientCount: number;
  clientSharePct: number | null;
  manualCount: number;
  manualSharePct: number | null;
  totalCount: number;
}

export interface CaptureSourceWeeklyPoint {
  weekStart: string;
  shortLabel: string; // 예: "11.14"
  clientCount: number;
  manualCount: number;
  manualSharePct: number | null;
}

export interface UnsupportedDomainRow {
  rank: number;
  normalizedHost: string;
  savedCards: number;
  uniqueSavers: number;
}

// 24. HYP-03: wishlist.funnel
export interface WishlistFunnelStep {
  stepNumber: 1 | 2 | 3 | 4;
  label: string;
  count: number;
  conversionPct: number | null;
}

export interface WishlistFunnelData {
  cardTotalBase: number;
  cardSteps: readonly WishlistFunnelStep[];
  userTotalBase: number;
  userSteps: readonly WishlistFunnelStep[];
}

// 25~27. HYP-04: context.memo, context.custom-tag, context.multi-board
export interface ContextUsageData {
  savedCardCount: number;
  savedUserCount: number;
  memo: {
    cardCount: number;
    cardRatePct: number | null;
  };
  customTag: {
    userCount: number;
    userRatePct: number | null;
    cardCount: number;
    cardRatePct: number | null;
  };
  multiBoard: {
    userCount: number;
    userRatePct: number | null;
    cardCount: number;
    cardRatePct: number | null;
  };
}

/**
 * 단일 BFF 캐시 응답에 담기는 전체 대시보드 페이로드 (최대 40개 키)
 */
export interface DashboardPayload {
  filters: DashboardFilters;
  freshness: FreshnessMeta;
  kpi01: {
    snapshot: SignupSnapshot;
    newPeriod: SignupNewPeriod;
    dailySeries: readonly SignupSeriesPoint[];
    weeklySeries: readonly SignupSeriesPoint[];
    channels: readonly SignupChannelRow[];
  };
  kpi02: {
    latestCompletedWeek: SaveWeeklyRow;
    periodAverage: SavePeriodAverage;
    activeUserAverage: SaveWeeklyActiveUserAverage;
    /** 오름차순(weekStart ASC) 고정 — 표 컴포넌트에서 최신순으로 정렬한다. */
    weeklyRows: readonly SaveWeeklyRow[];
  };
  kpi03: {
    summary: RetentionSummary;
    firstSaveWeeks: readonly RetentionFirstSaveWeekRow[];
  };
  kpi04: {
    rate: ProductRevisitRate;
    totalEvents: number;
    weeklyEvents: readonly ProductRevisitEventPoint[];
  };
  kpi05: {
    rate: OriginalOpenRate;
    firstLatency: OriginalOpenFirstLatency;
    /** 오름차순(weekStart ASC) 고정 — 표 컴포넌트에서 최신순으로 정렬한다. */
    weeklyRows: readonly OriginalOpenSeriesRow[];
  };
  retention: {
    actionMix: ActionMixData;
    segments: ActionSegmentData;
  };
  hypotheses: {
    multiMallSummary: MultiMallSummary;
    multiMallDistribution: readonly MultiMallDistributionRow[];
    funnel: WishlistFunnelData;
    mallPerformance: readonly MallPerformanceRow[];
    captureSourceShare: CaptureSourceShare;
    captureSourceWeekly: readonly CaptureSourceWeeklyPoint[];
    unsupportedDomains: readonly UnsupportedDomainRow[];
    contextUsage: ContextUsageData;
  };
}

export interface DashboardDataProvider {
  getDashboardPayload(filters: DashboardFilters): Promise<DashboardPayload>;
}
