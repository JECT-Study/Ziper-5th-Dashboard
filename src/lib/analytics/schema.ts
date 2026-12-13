import { z } from 'zod';
import { PERIOD_PRESETS, REVISIT_DAYS_PRESETS } from '@/lib/filter-params';
import type { DashboardPayload } from '@/lib/analytics/types';

/**
 * BFF 응답 및 API 계약 검증용 엄격 Zod 스키마 (zod v4 strictObject).
 * - 서버 계층·API Route·계약 테스트·PR 검증 스크립트에서만 사용한다.
 * - Client Component에서는 절대 import하지 않는다 (클라이언트 번들 zod 0건 유지).
 */

const nonNegInt = z.number().int().min(0);
const posInt = z.number().int().min(1);
const pctNullable = z.number().finite().min(0).max(100).nullable();
const nonNegFiniteNullable = z.number().finite().min(0).nullable();
const deltaPctNullable = z.number().finite().nullable();
const isoDateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected ISO YYYY-MM-DD');
const kstTimestampStr = z
  .string()
  .regex(/^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}$/, 'Expected KST YYYY.MM.DD HH:mm');
const weekBadgeSchema = z.enum(['this-week', 'last-week']).nullable();

export const DashboardFiltersSchema = z.strictObject({
  period: z.enum(PERIOD_PRESETS),
  revisitDays: z.union([
    z.literal(REVISIT_DAYS_PRESETS[0]),
    z.literal(REVISIT_DAYS_PRESETS[1]),
    z.literal(REVISIT_DAYS_PRESETS[2]),
    z.literal(REVISIT_DAYS_PRESETS[3]),
  ]),
  excludeTest: z.boolean(),
});

export const FreshnessMetaSchema = z.strictObject({
  generatedAtKst: kstTimestampStr,
  dateRangeLabel: z.string().min(1),
  periodDays: posInt,
  dataSource: z.enum(['mock', 'supabase']),
});

export const SignupSnapshotSchema = z.strictObject({
  activeCount: nonNegInt,
  withdrawnCount: nonNegInt,
  totalCount: nonNegInt,
  withdrawnSharePct: pctNullable,
});

export const SignupNewPeriodSchema = z.strictObject({
  currentCount: nonNegInt,
  previousCount: nonNegInt.nullable(),
  deltaPct: deltaPctNullable,
  comparisonLabel: z.string().min(1),
});

export const SignupSeriesPointSchema = z.strictObject({
  bucketKey: isoDateStr,
  label: z.string().min(1),
  activeCumulativeProxy: nonNegInt,
  newSignups: nonNegInt,
});

export const SignupChannelRowSchema = z.strictObject({
  provider: z.enum(['KAKAO', 'NAVER', 'APPLE', 'EMAIL']),
  label: z.string().min(1),
  count: nonNegInt,
  sharePct: pctNullable,
});

export const SaveWeeklyRowSchema = z.strictObject({
  weekStart: isoDateStr,
  rangeLabel: z.string().min(1),
  badge: weekBadgeSchema,
  isCompleteWeek: z.boolean(),
  totalSavedCards: nonNegInt,
  activeSavers: nonNegInt,
  avgPerSaver: nonNegFiniteNullable,
});

export const SavePeriodAverageSchema = z.strictObject({
  totalSavedCards: nonNegInt,
  equivalentWeeks: z.number().finite().min(0),
  weeklyEquivalentAverage: nonNegInt.nullable(),
});

export const SaveWeeklyActiveUserAverageSchema = z.strictObject({
  weekLabel: z.string().min(1),
  totalSavedCards: nonNegInt,
  activeUserBase: nonNegInt,
  avgPerActiveUser: nonNegFiniteNullable,
});

export const RetentionSummarySchema = z.strictObject({
  matureUserCount: nonNegInt,
  returnedUserCount: nonNegInt,
  returnRatePct: pctNullable,
  emptyReason: z.string().min(1).nullable(),
});

export const RetentionFirstSaveWeekRowSchema = z.strictObject({
  weekStart: isoDateStr,
  rangeLabel: z.string().min(1),
  isMatured: z.boolean(),
  matureUserCount: nonNegInt,
  returnedUserCount: nonNegInt,
  returnRatePct: pctNullable,
});

export const ProductRevisitRateSchema = z.strictObject({
  revisitDays: z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(14)]),
  matureCardCount: nonNegInt,
  revisitedCardCount: nonNegInt,
  cardRatePct: pctNullable,
  matureUserCount: nonNegInt,
  revisitedUserCount: nonNegInt,
  userRatePct: pctNullable,
  emptyReason: z.string().min(1).nullable(),
});

export const ProductRevisitEventPointSchema = z.strictObject({
  weekStart: isoDateStr,
  rangeLabel: z.string().min(1),
  eventCount: nonNegInt,
});

export const OriginalOpenRateSchema = z.strictObject({
  savedCardCount: nonNegInt,
  openedCardCount: nonNegInt,
  cardCtrPct: pctNullable,
  savedUserCount: nonNegInt,
  openedUserCount: nonNegInt,
  userConversionPct: pctNullable,
});

export const OriginalOpenFirstLatencySchema = z.strictObject({
  medianMinutes: nonNegFiniteNullable,
  formattedLabel: z.string().min(1).nullable(),
});

export const OriginalOpenSeriesRowSchema = z.strictObject({
  weekStart: isoDateStr,
  rangeLabel: z.string().min(1),
  badge: weekBadgeSchema,
  eventCount: nonNegInt,
  uniqueUsers: nonNegInt,
});

export const ActionMixCategoryRowSchema = z.strictObject({
  category: z.enum(['ARCHIVE', 'EXPLORE', 'SHOPPING', 'CURATE']),
  label: z.string().min(1),
  colorVar: z.string().min(1),
  periodCount: nonNegInt,
  periodSharePct: pctNullable,
  periodUniqueUsers: nonNegInt,
  after7dCount: nonNegInt,
  after7dSharePct: pctNullable,
});

export const ActionMixDataSchema = z.strictObject({
  periodTotalEvents: nonNegInt,
  after7dTotalEvents: nonNegInt,
  categories: z.array(ActionMixCategoryRowSchema).length(4),
});

export const ActionSegmentRowSchema = z.strictObject({
  segment: z.enum(['ONE_OFF', 'SHOPPER', 'CURATOR', 'COLLECTOR']),
  label: z.string().min(1),
  ruleDescription: z.string().min(1),
  colorVar: z.string().min(1),
  userCount: nonNegInt,
  sharePct: pctNullable,
  avgSavedCards: nonNegFiniteNullable,
});

export const ActionSegmentDataSchema = z.strictObject({
  matureUserCount: nonNegInt,
  emptyReason: z.string().min(1).nullable(),
  segments: z.array(ActionSegmentRowSchema).length(4),
});

export const MultiMallSummarySchema = z.strictObject({
  eligibleUserCount: nonNegInt,
  twoPlusUserCount: nonNegInt,
  twoPlusRatePct: pctNullable,
  threePlusUserCount: nonNegInt,
  threePlusRatePct: pctNullable,
  avgMallCount: nonNegFiniteNullable,
});

export const MultiMallDistributionRowSchema = z.strictObject({
  bucketLabel: z.enum(['1곳', '2곳', '3곳', '4곳+']),
  userCount: nonNegInt,
  sharePct: pctNullable,
});

export const MallPerformanceRowSchema = z.strictObject({
  mallGroup: z.enum(['무신사', '지그재그', '에이블리', '기타(미지원)']),
  savedCards: nonNegInt,
  revisitEvents: nonNegInt,
  originalOpenEvents: nonNegInt,
  originalOpenCtrPct: pctNullable,
});

export const CaptureSourceShareSchema = z.strictObject({
  clientCount: nonNegInt,
  clientSharePct: pctNullable,
  manualCount: nonNegInt,
  manualSharePct: pctNullable,
  totalCount: nonNegInt,
});

export const CaptureSourceWeeklyPointSchema = z.strictObject({
  weekStart: isoDateStr,
  shortLabel: z.string().min(1),
  clientCount: nonNegInt,
  manualCount: nonNegInt,
  manualSharePct: pctNullable,
});

export const UnsupportedDomainRowSchema = z.strictObject({
  rank: z.number().int().min(1).max(10),
  normalizedHost: z
    .string()
    .min(1)
    .regex(/^[a-z0-9.-]+(?::\d+)?$/, 'Expected normalized lowercase host without protocol/path'),
  savedCards: posInt,
  uniqueSavers: posInt,
});

export const WishlistFunnelStepSchema = z.strictObject({
  stepNumber: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  label: z.string().min(1),
  count: nonNegInt,
  conversionPct: pctNullable,
});

export const WishlistFunnelDataSchema = z.strictObject({
  cardTotalBase: nonNegInt,
  cardSteps: z.array(WishlistFunnelStepSchema).length(4),
  userTotalBase: nonNegInt,
  userSteps: z.array(WishlistFunnelStepSchema).length(4),
});

export const ContextUsageDataSchema = z.strictObject({
  savedCardCount: nonNegInt,
  savedUserCount: nonNegInt,
  memo: z.strictObject({
    cardCount: nonNegInt,
    cardRatePct: pctNullable,
  }),
  customTag: z.strictObject({
    userCount: nonNegInt,
    userRatePct: pctNullable,
    cardCount: nonNegInt,
    cardRatePct: pctNullable,
  }),
  multiBoard: z.strictObject({
    userCount: nonNegInt,
    userRatePct: pctNullable,
    cardCount: nonNegInt,
    cardRatePct: pctNullable,
  }),
});

export const DashboardPayloadSchema = z.strictObject({
  filters: DashboardFiltersSchema,
  freshness: FreshnessMetaSchema,
  kpi01: z.strictObject({
    snapshot: SignupSnapshotSchema,
    newPeriod: SignupNewPeriodSchema,
    dailySeries: z.array(SignupSeriesPointSchema),
    weeklySeries: z.array(SignupSeriesPointSchema),
    channels: z.array(SignupChannelRowSchema).length(4),
  }),
  kpi02: z.strictObject({
    latestCompletedWeek: SaveWeeklyRowSchema,
    periodAverage: SavePeriodAverageSchema,
    activeUserAverage: SaveWeeklyActiveUserAverageSchema,
    weeklyRows: z.array(SaveWeeklyRowSchema),
  }),
  kpi03: z.strictObject({
    summary: RetentionSummarySchema,
    firstSaveWeeks: z.array(RetentionFirstSaveWeekRowSchema),
  }),
  kpi04: z.strictObject({
    rate: ProductRevisitRateSchema,
    totalEvents: nonNegInt,
    weeklyEvents: z.array(ProductRevisitEventPointSchema),
  }),
  kpi05: z.strictObject({
    rate: OriginalOpenRateSchema,
    firstLatency: OriginalOpenFirstLatencySchema,
    weeklyRows: z.array(OriginalOpenSeriesRowSchema),
  }),
  retention: z.strictObject({
    actionMix: ActionMixDataSchema,
    segments: ActionSegmentDataSchema,
  }),
  hypotheses: z.strictObject({
    multiMallSummary: MultiMallSummarySchema,
    multiMallDistribution: z.array(MultiMallDistributionRowSchema).length(4),
    funnel: WishlistFunnelDataSchema,
    mallPerformance: z.array(MallPerformanceRowSchema).length(4),
    captureSourceShare: CaptureSourceShareSchema,
    captureSourceWeekly: z.array(CaptureSourceWeeklyPointSchema),
    unsupportedDomains: z.array(UnsupportedDomainRowSchema).max(10),
    contextUsage: ContextUsageDataSchema,
  }),
});

export type DashboardPayloadParsed = z.infer<typeof DashboardPayloadSchema>;

// Compile-time check: schema output must stay assignable to DashboardPayload
type AssertAssignable<To, From extends To> = [To, From];
type _CheckSchemaMatchesPayload = AssertAssignable<DashboardPayload, DashboardPayloadParsed>;
export type { _CheckSchemaMatchesPayload };

export const HealthResponseSchema = z.strictObject({
  status: z.enum(['ok', 'error']),
  checkedAtKst: kstTimestampStr,
  dataSource: z.enum(['mock', 'supabase']),
  database: z.strictObject({
    reachable: z.boolean(),
    readOnlyEnforced: z.boolean().nullable(),
    statementTimeout: z.string().nullable(),
    latencyMs: z.number().finite().min(0).nullable(),
  }),
  views: z.strictObject({
    expectedCount: z.literal(8),
    verifiedCount: nonNegInt,
    schemaContractValid: z.boolean(),
    missingViews: z.array(z.string()),
    unexpectedViews: z.array(z.string()),
    columnMismatches: z.array(z.string()),
    piiViolations: z.array(z.string()),
  }),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
