import 'server-only';
import type { DashboardFilters } from '@/lib/filter-params';
import type { AnalyticsSql } from '@/lib/db';
import {
  addKstDays,
  buildPeriodWindow,
  clipWeekRangeLabel,
  diffKstDays,
  enumerateIsoWeekStarts,
  enumerateKstDates,
  formatHeaderDateRange,
  formatKstTimestamp,
  formatLatencyMinutes,
  formatMonthDay,
  formatShortRangeLabel,
  kstDateStartToUtc,
} from '@/lib/analytics/kst';
import {
  DashboardPayloadSchema,
  HealthResponseSchema,
  type HealthResponse,
} from '@/lib/analytics/schema';
import {
  ANALYTICS_SCHEMA_NAME,
  diffViewContract,
  EXPECTED_VIEW_CONTRACTS,
  isStatementTimeoutWithinContract,
  type ActualViewColumnRow,
} from '@/lib/analytics/view-contract';
import type {
  ActionCategoryKey,
  ActionMixCategoryRow,
  ActionSegmentKey,
  ActionSegmentRow,
  CaptureSourceWeeklyPoint,
  DashboardDataProvider,
  DashboardPayload,
  MallPerformanceRow,
  MultiMallDistributionRow,
  OriginalOpenSeriesRow,
  ProductRevisitEventPoint,
  RetentionFirstSaveWeekRow,
  SaveWeeklyRow,
  SignupChannelRow,
  SignupSeriesPoint,
  UnsupportedDomainRow,
} from '@/lib/analytics/types';

/** F-03 사용자 행동 유형 분류 임계값 (PRD §3: 초기 실데이터 확인 후 조정 가능하도록 상수 분리) */
export const SEGMENT_THRESHOLDS = {
  shopperMinRatio: 0.3,
  curatorMinCustomBoards: 2,
} as const;

const CHANNEL_META: readonly { provider: SignupChannelRow['provider']; label: string }[] = [
  { provider: 'KAKAO', label: '카카오' },
  { provider: 'NAVER', label: '네이버' },
  { provider: 'APPLE', label: '애플' },
  { provider: 'EMAIL', label: '이메일' },
];

const ACTION_CATEGORY_META: readonly {
  category: ActionCategoryKey;
  label: string;
  colorVar: string;
}[] = [
  { category: 'ARCHIVE', label: '상품 저장', colorVar: 'var(--ziper-halo-series-save)' },
  { category: 'EXPLORE', label: '상품 다시 보기', colorVar: 'var(--primary)' },
  { category: 'SHOPPING', label: '원본 쇼핑몰 이동', colorVar: 'var(--ziper-halo-series-click)' },
  { category: 'CURATE', label: '보드·태그 정리', colorVar: 'var(--ziper-halo-series-organize)' },
];

const SEGMENT_META: readonly {
  segment: ActionSegmentKey;
  label: string;
  ruleDescription: string;
  colorVar: string;
}[] = [
  {
    segment: 'ONE_OFF',
    label: '1회성 이탈형',
    ruleDescription: '첫 저장 후 7일이 지난 뒤 기록된 행동 없음',
    colorVar: 'var(--secondary)',
  },
  {
    segment: 'SHOPPER',
    label: '쇼핑 전환형',
    ruleDescription: '원본 이동 1회 이상 · 이동 또는 구매 상품이 전체 저장의 30% 이상',
    colorVar: 'var(--ziper-halo-series-click)',
  },
  {
    segment: 'CURATOR',
    label: '큐레이션·비교형',
    ruleDescription:
      '탐색·정리 건수가 저장 건수 이상이거나, 직접 만든 활성 보드 2개 이상 보유 + 재조회 1회 이상',
    colorVar: 'var(--ziper-halo-series-organize)',
  },
  {
    segment: 'COLLECTOR',
    label: '수집형',
    ruleDescription: '7일 이후 활동했지만 위 유형에 속하지 않음 (저장 중심)',
    colorVar: 'var(--primary)',
  },
];

const MALL_GROUPS: readonly MallPerformanceRow['mallGroup'][] = [
  '무신사',
  '지그재그',
  '에이블리',
  '기타(미지원)',
];

const MULTI_MALL_BUCKETS: readonly MultiMallDistributionRow['bucketLabel'][] = [
  '1곳',
  '2곳',
  '3곳',
  '4곳+',
];

function toInt(value: unknown): number {
  if (typeof value === 'number') return Math.trunc(value);
  if (typeof value === 'string' && value.length > 0) return Number.parseInt(value, 10);
  return 0;
}

function toNumOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function pct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return round1((numerator / denominator) * 100);
}

function weekBadge(
  weekStart: string,
  thisWeekStart: string,
  lastWeekStart: string,
): 'this-week' | 'last-week' | null {
  if (weekStart === thisWeekStart) return 'this-week';
  if (weekStart === lastWeekStart) return 'last-week';
  return null;
}

export class PostgresDashboardDataProvider implements DashboardDataProvider {
  private readonly sql: AnalyticsSql;
  private readonly excludedUserIds: readonly number[];
  private readonly nowProvider: () => Date;

  constructor(
    sql: AnalyticsSql,
    excludedUserIds: readonly number[] = [],
    nowProvider: () => Date = () => new Date(),
  ) {
    this.sql = sql;
    this.excludedUserIds = excludedUserIds;
    this.nowProvider = nowProvider;
  }

  async getDashboardPayload(filters: DashboardFilters): Promise<DashboardPayload> {
    const now = this.nowProvider();
    const win = buildPeriodWindow(filters.period, now);
    const nowIso = now.toISOString();
    const periodStartIso = win.periodStartUtc ? win.periodStartUtc.toISOString() : null;
    const prevStartIso = win.previousStartUtc ? win.previousStartUtc.toISOString() : null;
    const thisWeekStartIso = kstDateStartToUtc(win.thisWeekStartKst).toISOString();
    const lastWeekStartIso = kstDateStartToUtc(win.lastWeekStartKst).toISOString();
    const excludedIds =
      filters.excludeTest && this.excludedUserIds.length > 0 ? [...this.excludedUserIds] : [-1];
    // Plain text array literal + explicit ::bigint[] cast avoids postgres.js cold-start typeArrayMap races
    const excludedParam = `{${excludedIds.join(',')}}`;
    const revisitDays = filters.revisitDays;

    const sql = this.sql;

    const [
      userBoundsRows,
      signupSnapshotRows,
      signupChannelRows,
      signupDailyRows,
      signupWeeklyRows,
      saveBoundsRows,
      saveLastWeekRows,
      saveWeeklyRowsRaw,
      savePeriodTotalRows,
      retentionUserRows,
      unmaturedFirstSaveWeekRows,
      revisitRateRows,
      revisitWeeklyRowsRaw,
      openRateLatencyRows,
      openWeeklyRowsRaw,
      actionMixRowsRaw,
      multiMallRowsRaw,
      mallSavedRowsRaw,
      mallEventRowsRaw,
      captureWeeklyRowsRaw,
      unsupportedDomainRowsRaw,
      funnelCardRows,
      funnelUserRows,
      contextCardRows,
      contextTagUserRows,
      contextMultiBoardUserRows,
    ] = await Promise.all([
      // 1a. Earliest user KST date (used for period='all' range)
      sql<{ earliest_date: string | null }[]>`
        SELECT to_char(MIN(created_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS earliest_date
        FROM ziper_analytics.v_users
        WHERE created_at <= ${nowIso}::timestamptz
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
      `,

      // 1b. KPI-01 snapshot & new period & baseline active before period
      sql<
        {
          active_count: string;
          withdrawn_count: string;
          total_count: string;
          current_new: string;
          previous_new: string;
          baseline_active_before_period: string;
          active_before_this_week: string;
        }[]
      >`
        SELECT
          COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active_count,
          COUNT(*) FILTER (WHERE status <> 'ACTIVE') AS withdrawn_count,
          COUNT(*) AS total_count,
          COUNT(*) FILTER (
            WHERE ${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz
          ) AS current_new,
          COUNT(*) FILTER (
            WHERE ${prevStartIso}::timestamptz IS NOT NULL
              AND created_at >= ${prevStartIso}::timestamptz
              AND created_at < ${periodStartIso}::timestamptz
          ) AS previous_new,
          COUNT(*) FILTER (
            WHERE status = 'ACTIVE'
              AND ${periodStartIso}::timestamptz IS NOT NULL
              AND created_at < ${periodStartIso}::timestamptz
          ) AS baseline_active_before_period,
          COUNT(*) FILTER (
            WHERE status = 'ACTIVE'
              AND created_at < ${thisWeekStartIso}::timestamptz
          ) AS active_before_this_week
        FROM ziper_analytics.v_users
        WHERE created_at <= ${nowIso}::timestamptz
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
      `,

      // 1c. KPI-01 signup channels
      sql<{ provider: string; cnt: string }[]>`
        SELECT
          CASE
            WHEN auth_provider IN ('KAKAO', 'NAVER', 'APPLE', 'EMAIL') THEN auth_provider
            ELSE 'EMAIL'
          END AS provider,
          COUNT(*) AS cnt
        FROM ziper_analytics.v_users
        WHERE created_at <= ${nowIso}::timestamptz
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
      `,

      // 1d. KPI-01 daily signups in period
      sql<{ bucket_key: string; new_signups: string; active_new: string }[]>`
        SELECT
          to_char(created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS bucket_key,
          COUNT(*) AS new_signups,
          COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active_new
        FROM ziper_analytics.v_users
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
        ORDER BY 1 ASC
      `,

      // 1e. KPI-01 weekly signups in period
      sql<{ bucket_key: string; new_signups: string; active_new: string }[]>`
        SELECT
          to_char(date_trunc('week', created_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS bucket_key,
          COUNT(*) AS new_signups,
          COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active_new
        FROM ziper_analytics.v_users
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
        ORDER BY 1 ASC
      `,

      // 2a. Earliest card KST date (for period='all' Q6 save.period-average)
      sql<{ earliest_card_date: string | null }[]>`
        SELECT to_char(MIN(created_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS earliest_card_date
        FROM ziper_analytics.v_product_cards
        WHERE created_at <= ${nowIso}::timestamptz
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
      `,

      // 2b. KPI-02 latest completed ISO week (period-independent, Q6)
      sql<{ total_saved_cards: string; active_savers: string }[]>`
        SELECT
          COUNT(*) AS total_saved_cards,
          COUNT(DISTINCT user_id) AS active_savers
        FROM ziper_analytics.v_product_cards
        WHERE created_at >= ${lastWeekStartIso}::timestamptz
          AND created_at < ${thisWeekStartIso}::timestamptz
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
      `,

      // 2c. KPI-02 weekly rows in period (ASC)
      sql<{ week_start: string; total_saved_cards: string; active_savers: string }[]>`
        SELECT
          to_char(date_trunc('week', created_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS week_start,
          COUNT(*) AS total_saved_cards,
          COUNT(DISTINCT user_id) AS active_savers
        FROM ziper_analytics.v_product_cards
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
        ORDER BY 1 ASC
      `,

      // 2d. KPI-02 period total saved cards & unique savers
      sql<{ total_saved_cards: string; unique_savers: string }[]>`
        SELECT
          COUNT(*) AS total_saved_cards,
          COUNT(DISTINCT user_id) AS unique_savers
        FROM ziper_analytics.v_product_cards
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
      `,

      // 3a. KPI-03 & F-03 Segments: per-mature-user metrics (single coherent cohort!)
      sql<
        {
          user_id: string;
          first_save_week: string;
          after7d_actions: string;
          total_saved_cards: string;
          open_events: string;
          shopping_cards: string;
          archive_actions: string;
          explore_actions: string;
          curate_actions: string;
          custom_active_boards: string;
          view_detail_events: string;
        }[]
      >`
        WITH first_saves AS (
          SELECT
            user_id,
            MIN(created_at) AS first_saved_at,
            COUNT(*) AS total_saved_cards
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
          GROUP BY user_id
        ),
        mature_cohort AS (
          SELECT
            user_id,
            first_saved_at,
            total_saved_cards,
            to_char(date_trunc('week', first_saved_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS first_save_week
          FROM first_saves
          WHERE (${periodStartIso}::timestamptz IS NULL OR first_saved_at >= ${periodStartIso}::timestamptz)
            AND first_saved_at <= ${nowIso}::timestamptz - INTERVAL '7 days'
        ),
        action_stats AS (
          SELECT
            mc.user_id,
            COUNT(*) FILTER (
              WHERE ua.action_at >= mc.first_saved_at + INTERVAL '7 days'
                AND ua.action_at <= ${nowIso}::timestamptz
            ) AS after7d_actions,
            COUNT(*) FILTER (WHERE ua.action_category = 'ARCHIVE') AS archive_actions,
            COUNT(*) FILTER (WHERE ua.action_category = 'EXPLORE') AS explore_actions,
            COUNT(*) FILTER (WHERE ua.action_category = 'CURATE') AS curate_actions
          FROM mature_cohort mc
          LEFT JOIN ziper_analytics.v_user_actions ua
            ON ua.user_id = mc.user_id
           AND ua.action_at <= ${nowIso}::timestamptz
          GROUP BY mc.user_id
        ),
        event_stats AS (
          SELECT
            mc.user_id,
            COUNT(*) FILTER (WHERE uce.event_type = 'OPEN_ORIGINAL_URL') AS open_events,
            COUNT(*) FILTER (WHERE uce.event_type = 'VIEW_DETAIL') AS view_detail_events
          FROM mature_cohort mc
          LEFT JOIN ziper_analytics.v_user_card_events uce
            ON uce.user_id = mc.user_id
           AND uce.viewed_at <= ${nowIso}::timestamptz
          GROUP BY mc.user_id
        ),
        shopping_card_stats AS (
          SELECT
            mc.user_id,
            COUNT(DISTINCT pc.card_id) AS shopping_cards
          FROM mature_cohort mc
          JOIN ziper_analytics.v_product_cards pc
            ON pc.user_id = mc.user_id
           AND pc.created_at <= ${nowIso}::timestamptz
          WHERE pc.status = 'PURCHASED'
             OR EXISTS (
               SELECT 1
               FROM ziper_analytics.v_user_card_events uce
               WHERE uce.card_id = pc.card_id
                 AND uce.event_type = 'OPEN_ORIGINAL_URL'
                 AND uce.viewed_at <= ${nowIso}::timestamptz
             )
          GROUP BY mc.user_id
        ),
        board_stats AS (
          SELECT
            mc.user_id,
            COUNT(*) AS custom_active_boards
          FROM mature_cohort mc
          JOIN ziper_analytics.v_product_boards pb
            ON pb.user_id = mc.user_id
           AND pb.modifiable = TRUE
           AND pb.is_deleted = FALSE
           AND pb.created_at <= ${nowIso}::timestamptz
          GROUP BY mc.user_id
        )
        SELECT
          mc.user_id,
          mc.first_save_week,
          COALESCE(ast.after7d_actions, 0) AS after7d_actions,
          mc.total_saved_cards,
          COALESCE(est.open_events, 0) AS open_events,
          COALESCE(scs.shopping_cards, 0) AS shopping_cards,
          COALESCE(ast.archive_actions, 0) AS archive_actions,
          COALESCE(ast.explore_actions, 0) AS explore_actions,
          COALESCE(ast.curate_actions, 0) AS curate_actions,
          COALESCE(bs.custom_active_boards, 0) AS custom_active_boards,
          COALESCE(est.view_detail_events, 0) AS view_detail_events
        FROM mature_cohort mc
        LEFT JOIN action_stats ast ON ast.user_id = mc.user_id
        LEFT JOIN event_stats est ON est.user_id = mc.user_id
        LEFT JOIN shopping_card_stats scs ON scs.user_id = mc.user_id
        LEFT JOIN board_stats bs ON bs.user_id = mc.user_id
      `,

      // 3b. Unmatured first-save weeks within period (to display pending week chips cleanly)
      sql<{ first_save_week: string }[]>`
        WITH first_saves AS (
          SELECT user_id, MIN(created_at) AS first_saved_at
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
          GROUP BY user_id
        )
        SELECT DISTINCT
          to_char(date_trunc('week', first_saved_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS first_save_week
        FROM first_saves
        WHERE (${periodStartIso}::timestamptz IS NULL OR first_saved_at >= ${periodStartIso}::timestamptz)
          AND first_saved_at > ${nowIso}::timestamptz - INTERVAL '7 days'
        ORDER BY 1 ASC
      `,

      // 4a. KPI-04 mature revisit rate (card & user)
      sql<
        {
          mature_card_count: string;
          revisited_card_count: string;
          mature_user_count: string;
          revisited_user_count: string;
        }[]
      >`
        WITH mature_cards AS (
          SELECT
            pc.card_id,
            pc.user_id,
            EXISTS (
              SELECT 1
              FROM ziper_analytics.v_user_card_events uce
              WHERE uce.card_id = pc.card_id
                AND uce.event_type = 'VIEW_DETAIL'
                AND uce.viewed_at >= pc.created_at + (${revisitDays}::int * INTERVAL '1 day')
                AND uce.viewed_at <= ${nowIso}::timestamptz
            ) AS is_revisited
          FROM ziper_analytics.v_product_cards pc
          WHERE pc.created_at <= ${nowIso}::timestamptz - (${revisitDays}::int * INTERVAL '1 day')
            AND (${periodStartIso}::timestamptz IS NULL OR pc.created_at >= ${periodStartIso}::timestamptz)
            AND NOT (pc.user_id = ANY(${excludedParam}::bigint[]))
        )
        SELECT
          COUNT(*) AS mature_card_count,
          COUNT(*) FILTER (WHERE is_revisited) AS revisited_card_count,
          COUNT(DISTINCT user_id) AS mature_user_count,
          COUNT(DISTINCT user_id) FILTER (WHERE is_revisited) AS revisited_user_count
        FROM mature_cards
      `,

      // 4b. KPI-04 weekly revisit events (Q1: event viewed_at IN period, includes older cards)
      sql<{ week_start: string; event_count: string }[]>`
        SELECT
          to_char(date_trunc('week', uce.viewed_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS week_start,
          COUNT(*) AS event_count
        FROM ziper_analytics.v_user_card_events uce
        JOIN ziper_analytics.v_product_cards pc
          ON pc.card_id = uce.card_id
        WHERE uce.event_type = 'VIEW_DETAIL'
          AND uce.viewed_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR uce.viewed_at >= ${periodStartIso}::timestamptz)
          AND uce.viewed_at >= pc.created_at + (${revisitDays}::int * INTERVAL '1 day')
          AND NOT (pc.user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
        ORDER BY 1 ASC
      `,

      // 5a. KPI-05 original open rate & first-open median latency (period saved cards)
      sql<
        {
          saved_card_count: string;
          opened_card_count: string;
          saved_user_count: string;
          opened_user_count: string;
          median_minutes: string | null;
        }[]
      >`
        WITH period_cards AS (
          SELECT card_id, user_id, created_at
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        ),
        first_opens AS (
          SELECT
            pc.card_id,
            pc.user_id,
            pc.created_at,
            MIN(uce.viewed_at) AS first_open_at
          FROM period_cards pc
          LEFT JOIN ziper_analytics.v_user_card_events uce
            ON uce.card_id = pc.card_id
           AND uce.event_type = 'OPEN_ORIGINAL_URL'
           AND uce.viewed_at >= pc.created_at
           AND uce.viewed_at <= ${nowIso}::timestamptz
          GROUP BY pc.card_id, pc.user_id, pc.created_at
        )
        SELECT
          COUNT(*) AS saved_card_count,
          COUNT(*) FILTER (WHERE first_open_at IS NOT NULL) AS opened_card_count,
          COUNT(DISTINCT user_id) AS saved_user_count,
          COUNT(DISTINCT user_id) FILTER (WHERE first_open_at IS NOT NULL) AS opened_user_count,
          PERCENTILE_CONT(0.5) WITHIN GROUP (
            ORDER BY EXTRACT(EPOCH FROM (first_open_at - created_at)) / 60.0
          ) FILTER (WHERE first_open_at IS NOT NULL) AS median_minutes
        FROM first_opens
      `,

      // 5b. KPI-05 weekly original-open events (Q1: event viewed_at IN period)
      sql<{ week_start: string; event_count: string; unique_users: string }[]>`
        SELECT
          to_char(date_trunc('week', uce.viewed_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS week_start,
          COUNT(*) AS event_count,
          COUNT(DISTINCT uce.user_id) AS unique_users
        FROM ziper_analytics.v_user_card_events uce
        WHERE uce.event_type = 'OPEN_ORIGINAL_URL'
          AND uce.viewed_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR uce.viewed_at >= ${periodStartIso}::timestamptz)
          AND NOT (uce.user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
        ORDER BY 1 ASC
      `,

      // 6. F-03 Action Mix (Q5: period 전체 vs period 중 첫 저장 7일+ 이후 행동)
      sql<
        {
          action_category: string;
          period_count: string;
          period_unique_users: string;
          after7d_count: string;
        }[]
      >`
        WITH first_saves AS (
          SELECT user_id, MIN(created_at) AS first_saved_at
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
          GROUP BY user_id
        )
        SELECT
          ua.action_category,
          COUNT(*) AS period_count,
          COUNT(DISTINCT ua.user_id) AS period_unique_users,
          COUNT(*) FILTER (
            WHERE fs.first_saved_at IS NOT NULL
              AND ua.action_at >= fs.first_saved_at + INTERVAL '7 days'
          ) AS after7d_count
        FROM ziper_analytics.v_user_actions ua
        LEFT JOIN first_saves fs ON fs.user_id = ua.user_id
        WHERE ua.action_category IN ('ARCHIVE', 'EXPLORE', 'SHOPPING', 'CURATE')
          AND ua.action_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR ua.action_at >= ${periodStartIso}::timestamptz)
          AND NOT (ua.user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY ua.action_category
      `,

      // 7. HYP-01 Multi-Mall eligible users (>= 2 saved cards in period)
      sql<{ mall_count: string }[]>`
        SELECT
          GREATEST(1, COUNT(DISTINCT mall_key)) AS mall_count
        FROM ziper_analytics.v_product_cards
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY user_id
        HAVING COUNT(*) >= 2
      `,

      // 8a. HYP-02 Mall saved cards & period-saved-card CTR
      sql<{ mall_group: string; saved_cards: string; opened_cards: string }[]>`
        WITH period_cards AS (
          SELECT
            pc.card_id,
            CASE
              WHEN COALESCE(pc.is_supported_mall, FALSE) AND pc.shop IN ('무신사', '지그재그', '에이블리')
                THEN pc.shop
              ELSE '기타(미지원)'
            END AS mall_group,
            EXISTS (
              SELECT 1
              FROM ziper_analytics.v_user_card_events uce
              WHERE uce.card_id = pc.card_id
                AND uce.event_type = 'OPEN_ORIGINAL_URL'
                AND uce.viewed_at >= pc.created_at
                AND uce.viewed_at <= ${nowIso}::timestamptz
            ) AS is_opened
          FROM ziper_analytics.v_product_cards pc
          WHERE pc.created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR pc.created_at >= ${periodStartIso}::timestamptz)
            AND NOT (pc.user_id = ANY(${excludedParam}::bigint[]))
        )
        SELECT
          mall_group,
          COUNT(*) AS saved_cards,
          COUNT(*) FILTER (WHERE is_opened) AS opened_cards
        FROM period_cards
        GROUP BY mall_group
      `,

      // 8b. HYP-02 Mall period events (revisit + original open, Q1 event rule)
      sql<{ mall_group: string; revisit_events: string; original_open_events: string }[]>`
        SELECT
          CASE
            WHEN COALESCE(pc.is_supported_mall, FALSE) AND pc.shop IN ('무신사', '지그재그', '에이블리')
              THEN pc.shop
            ELSE '기타(미지원)'
          END AS mall_group,
          COUNT(*) FILTER (WHERE uce.event_type = 'VIEW_DETAIL') AS revisit_events,
          COUNT(*) FILTER (WHERE uce.event_type = 'OPEN_ORIGINAL_URL') AS original_open_events
        FROM ziper_analytics.v_user_card_events uce
        JOIN ziper_analytics.v_product_cards pc
          ON pc.card_id = uce.card_id
        WHERE uce.event_type IN ('VIEW_DETAIL', 'OPEN_ORIGINAL_URL')
          AND uce.viewed_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR uce.viewed_at >= ${periodStartIso}::timestamptz)
          AND NOT (pc.user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
      `,

      // 8c. HYP-02 Capture source weekly (CLIENT vs MANUAL)
      sql<{ week_start: string; client_count: string; manual_count: string }[]>`
        SELECT
          to_char(date_trunc('week', created_at AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD') AS week_start,
          COUNT(*) FILTER (WHERE metadata_source = 'CLIENT') AS client_count,
          COUNT(*) FILTER (WHERE metadata_source <> 'CLIENT') AS manual_count
        FROM ziper_analytics.v_product_cards
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY 1
        ORDER BY 1 ASC
      `,

      // 8d. HYP-02 Unsupported domain ranking Top 10 (Q3: all input methods)
      sql<{ normalized_host: string; saved_cards: string; unique_savers: string }[]>`
        SELECT
          normalized_host,
          COUNT(*) AS saved_cards,
          COUNT(DISTINCT user_id) AS unique_savers
        FROM ziper_analytics.v_product_cards
        WHERE created_at <= ${nowIso}::timestamptz
          AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
          AND NOT COALESCE(is_supported_mall, FALSE)
          AND normalized_host IS NOT NULL
          AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        GROUP BY normalized_host
        ORDER BY COUNT(*) DESC, COUNT(DISTINCT user_id) DESC, normalized_host ASC
        LIMIT 10
      `,

      // 9a. HYP-03 Funnel (card basis)
      sql<
        {
          total_cards: string;
          viewed_cards: string;
          opened_cards: string;
          purchased_cards: string;
        }[]
      >`
        WITH period_cards AS (
          SELECT
            pc.card_id,
            pc.status,
            EXISTS (
              SELECT 1
              FROM ziper_analytics.v_user_card_events uce
              WHERE uce.card_id = pc.card_id
                AND uce.event_type = 'VIEW_DETAIL'
                AND uce.viewed_at >= pc.created_at
                AND uce.viewed_at <= ${nowIso}::timestamptz
            ) AS has_view,
            EXISTS (
              SELECT 1
              FROM ziper_analytics.v_user_card_events uce
              WHERE uce.card_id = pc.card_id
                AND uce.event_type = 'OPEN_ORIGINAL_URL'
                AND uce.viewed_at >= pc.created_at
                AND uce.viewed_at <= ${nowIso}::timestamptz
            ) AS has_open
          FROM ziper_analytics.v_product_cards pc
          WHERE pc.created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR pc.created_at >= ${periodStartIso}::timestamptz)
            AND NOT (pc.user_id = ANY(${excludedParam}::bigint[]))
        )
        SELECT
          COUNT(*) AS total_cards,
          COUNT(*) FILTER (WHERE has_view) AS viewed_cards,
          COUNT(*) FILTER (WHERE has_open) AS opened_cards,
          COUNT(*) FILTER (WHERE status = 'PURCHASED') AS purchased_cards
        FROM period_cards
      `,

      // 9b. HYP-03 Funnel (user basis)
      sql<
        {
          total_users: string;
          viewed_users: string;
          opened_users: string;
          purchased_users: string;
        }[]
      >`
        WITH period_cards AS (
          SELECT
            pc.card_id,
            pc.user_id,
            pc.status,
            EXISTS (
              SELECT 1
              FROM ziper_analytics.v_user_card_events uce
              WHERE uce.card_id = pc.card_id
                AND uce.event_type = 'VIEW_DETAIL'
                AND uce.viewed_at >= pc.created_at
                AND uce.viewed_at <= ${nowIso}::timestamptz
            ) AS has_view,
            EXISTS (
              SELECT 1
              FROM ziper_analytics.v_user_card_events uce
              WHERE uce.card_id = pc.card_id
                AND uce.event_type = 'OPEN_ORIGINAL_URL'
                AND uce.viewed_at >= pc.created_at
                AND uce.viewed_at <= ${nowIso}::timestamptz
            ) AS has_open
          FROM ziper_analytics.v_product_cards pc
          WHERE pc.created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR pc.created_at >= ${periodStartIso}::timestamptz)
            AND NOT (pc.user_id = ANY(${excludedParam}::bigint[]))
        )
        SELECT
          COUNT(DISTINCT user_id) AS total_users,
          COUNT(DISTINCT user_id) FILTER (WHERE has_view) AS viewed_users,
          COUNT(DISTINCT user_id) FILTER (WHERE has_open) AS opened_users,
          COUNT(DISTINCT user_id) FILTER (WHERE status = 'PURCHASED') AS purchased_users
        FROM period_cards
      `,

      // 10a. HYP-04 Context usage (card-level: memo, custom tag linked, multi-board linked)
      sql<
        {
          memo_cards: string;
          custom_tag_cards: string;
          multi_board_cards: string;
        }[]
      >`
        WITH period_cards AS (
          SELECT card_id, has_memo
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        ),
        tagged_cards AS (
          SELECT DISTINCT pct.card_id
          FROM ziper_analytics.v_product_card_tags pct
          JOIN ziper_analytics.v_tags t ON t.tag_id = pct.tag_id
          WHERE t.is_default = FALSE
            AND pct.created_at <= ${nowIso}::timestamptz
        ),
        multi_board_card_ids AS (
          SELECT pbc.card_id
          FROM ziper_analytics.v_product_board_cards pbc
          JOIN ziper_analytics.v_product_boards pb ON pb.board_id = pbc.board_id
          WHERE pbc.is_deleted = FALSE
            AND pb.is_deleted = FALSE
            AND pbc.created_at <= ${nowIso}::timestamptz
            AND pb.created_at <= ${nowIso}::timestamptz
          GROUP BY pbc.card_id
          HAVING COUNT(DISTINCT pbc.board_id) >= 2
        )
        SELECT
          COUNT(*) FILTER (WHERE pc.has_memo = TRUE) AS memo_cards,
          COUNT(*) FILTER (WHERE tc.card_id IS NOT NULL) AS custom_tag_cards,
          COUNT(*) FILTER (WHERE mb.card_id IS NOT NULL) AS multi_board_cards
        FROM period_cards pc
        LEFT JOIN tagged_cards tc ON tc.card_id = pc.card_id
        LEFT JOIN multi_board_card_ids mb ON mb.card_id = pc.card_id
      `,

      // 10b. HYP-04 custom tag owning users among period savers (Q2)
      sql<{ custom_tag_users: string }[]>`
        WITH period_savers AS (
          SELECT DISTINCT user_id
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        )
        SELECT COUNT(DISTINCT ps.user_id) AS custom_tag_users
        FROM period_savers ps
        JOIN ziper_analytics.v_tags t
          ON t.user_id = ps.user_id
         AND t.is_default = FALSE
         AND t.created_at <= ${nowIso}::timestamptz
      `,

      // 10c. HYP-04 multi-board users among period savers (>= 2 active boards incl. default, Q2 & Q7)
      sql<{ multi_board_users: string }[]>`
        WITH period_savers AS (
          SELECT DISTINCT user_id
          FROM ziper_analytics.v_product_cards
          WHERE created_at <= ${nowIso}::timestamptz
            AND (${periodStartIso}::timestamptz IS NULL OR created_at >= ${periodStartIso}::timestamptz)
            AND NOT (user_id = ANY(${excludedParam}::bigint[]))
        ),
        active_board_counts AS (
          SELECT pb.user_id
          FROM ziper_analytics.v_product_boards pb
          JOIN period_savers ps ON ps.user_id = pb.user_id
          WHERE pb.is_deleted = FALSE
            AND pb.created_at <= ${nowIso}::timestamptz
          GROUP BY pb.user_id
          HAVING COUNT(*) >= 2
        )
        SELECT COUNT(*) AS multi_board_users
        FROM active_board_counts
      `,
    ]);

    // --- Freshness & effective period range ---
    const earliestUserDate = userBoundsRows[0]?.earliest_date ?? null;
    const earliestCardDate = saveBoundsRows[0]?.earliest_card_date ?? null;
    const earliestAnyDate =
      earliestUserDate && earliestCardDate
        ? earliestUserDate < earliestCardDate
          ? earliestUserDate
          : earliestCardDate
        : (earliestUserDate ?? earliestCardDate);

    const effectiveStartDate = win.periodStartDateKst ?? earliestAnyDate ?? win.todayKst;
    const periodDays =
      win.fixedDays ?? Math.max(1, diffKstDays(effectiveStartDate, win.todayKst) + 1);
    const dateRangeLabel = formatHeaderDateRange(effectiveStartDate, win.todayKst);

    // --- KPI-01 ---
    const snapRow = signupSnapshotRows[0];
    const activeCount = toInt(snapRow?.active_count);
    const withdrawnCount = toInt(snapRow?.withdrawn_count);
    const totalCount = toInt(snapRow?.total_count);
    const currentNew = toInt(snapRow?.current_new);
    const previousNew = filters.period === 'all' ? null : toInt(snapRow?.previous_new);
    const baselineActive = toInt(snapRow?.baseline_active_before_period);
    const activeBeforeThisWeek = toInt(snapRow?.active_before_this_week);

    const deltaPct =
      previousNew === null || previousNew === 0
        ? null
        : round1(((currentNew - previousNew) / previousNew) * 100);
    const comparisonLabel =
      filters.period === 'all' || previousNew === null
        ? '비교 기간 없음'
        : deltaPct === null
          ? `${win.prevLabel} 0명 (증감률 산출 불가)`
          : `${win.prevLabel} ${previousNew.toLocaleString()}명 대비 ${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%`;

    const channelMap = new Map<string, number>();
    for (const row of signupChannelRows) {
      channelMap.set(row.provider, toInt(row.cnt));
    }
    const channels: SignupChannelRow[] = CHANNEL_META.map(({ provider, label }) => {
      const count = channelMap.get(provider) ?? 0;
      return { provider, label, count, sharePct: pct(count, totalCount) };
    });

    const dailySignupMap = new Map(
      signupDailyRows.map((r) => [
        r.bucket_key,
        { newSignups: toInt(r.new_signups), activeNew: toInt(r.active_new) },
      ]),
    );
    const dailySeries: SignupSeriesPoint[] = [];
    if (totalCount > 0) {
      const seriesStart = win.periodStartDateKst ?? earliestUserDate ?? win.todayKst;
      let runningActive = baselineActive;
      for (const dateKey of enumerateKstDates(seriesStart, win.todayKst)) {
        const entry = dailySignupMap.get(dateKey);
        const newSignups = entry?.newSignups ?? 0;
        runningActive += entry?.activeNew ?? 0;
        dailySeries.push({
          bucketKey: dateKey,
          label: formatMonthDay(dateKey),
          activeCumulativeProxy: runningActive,
          newSignups,
        });
      }
    }

    const weeklySignupMap = new Map(
      signupWeeklyRows.map((r) => [
        r.bucket_key,
        { newSignups: toInt(r.new_signups), activeNew: toInt(r.active_new) },
      ]),
    );
    const weeklySeries: SignupSeriesPoint[] = [];
    if (totalCount > 0) {
      const seriesStart = win.periodStartDateKst ?? earliestUserDate ?? win.todayKst;
      let runningActive = baselineActive;
      for (const weekStart of enumerateIsoWeekStarts(seriesStart, win.todayKst)) {
        const entry = weeklySignupMap.get(weekStart);
        const newSignups = entry?.newSignups ?? 0;
        runningActive += entry?.activeNew ?? 0;
        weeklySeries.push({
          bucketKey: weekStart,
          label: clipWeekRangeLabel(weekStart, seriesStart, win.todayKst),
          activeCumulativeProxy: runningActive,
          newSignups,
        });
      }
    }

    // --- KPI-02 ---
    const lastWeekSaved = toInt(saveLastWeekRows[0]?.total_saved_cards);
    const lastWeekSavers = toInt(saveLastWeekRows[0]?.active_savers);
    const latestCompletedWeek: SaveWeeklyRow = {
      weekStart: win.lastWeekStartKst,
      rangeLabel: formatShortRangeLabel(
        win.lastWeekStartKst,
        addKstDays(win.lastWeekStartKst, 6),
      ),
      badge: 'last-week',
      isCompleteWeek: true,
      totalSavedCards: lastWeekSaved,
      activeSavers: lastWeekSavers,
      avgPerSaver: lastWeekSavers > 0 ? round1(lastWeekSaved / lastWeekSavers) : null,
    };

    const totalSavedInPeriod = toInt(savePeriodTotalRows[0]?.total_saved_cards);
    const saveSpanDays =
      win.fixedDays ??
      (earliestCardDate ? Math.max(1, diffKstDays(earliestCardDate, win.todayKst) + 1) : 0);
    const equivalentWeeks = saveSpanDays > 0 ? round2(saveSpanDays / 7) : 0;

    const saveWeeklyMap = new Map(
      saveWeeklyRowsRaw.map((r) => [
        r.week_start,
        {
          totalSavedCards: toInt(r.total_saved_cards),
          activeSavers: toInt(r.active_savers),
        },
      ]),
    );
    const saveWeeklyRows: SaveWeeklyRow[] = [];
    if (totalSavedInPeriod > 0) {
      const seriesStart = win.periodStartDateKst ?? earliestCardDate ?? win.todayKst;
      for (const weekStart of enumerateIsoWeekStarts(seriesStart, win.todayKst)) {
        const entry = saveWeeklyMap.get(weekStart);
        const totalCards = entry?.totalSavedCards ?? 0;
        const activeSavers = entry?.activeSavers ?? 0;
        saveWeeklyRows.push({
          weekStart,
          rangeLabel: clipWeekRangeLabel(weekStart, seriesStart, win.todayKst),
          badge: weekBadge(weekStart, win.thisWeekStartKst, win.lastWeekStartKst),
          isCompleteWeek: weekStart < win.thisWeekStartKst,
          totalSavedCards: totalCards,
          activeSavers,
          avgPerSaver: activeSavers > 0 ? round1(totalCards / activeSavers) : null,
        });
      }
    }

    // --- KPI-03 & F-03 Segments ---
    const matureUserCount = retentionUserRows.length;
    let returnedUserCount = 0;

    const weekRetMap = new Map<string, { mature: number; returned: number }>();
    const segBuckets: Record<ActionSegmentKey, { users: number; totalSaved: number }> = {
      ONE_OFF: { users: 0, totalSaved: 0 },
      SHOPPER: { users: 0, totalSaved: 0 },
      CURATOR: { users: 0, totalSaved: 0 },
      COLLECTOR: { users: 0, totalSaved: 0 },
    };

    for (const row of retentionUserRows) {
      const after7d = toInt(row.after7d_actions);
      const totalSaved = toInt(row.total_saved_cards);
      const openEvents = toInt(row.open_events);
      const shoppingCards = toInt(row.shopping_cards);
      const archiveActions = toInt(row.archive_actions);
      const exploreActions = toInt(row.explore_actions);
      const curateActions = toInt(row.curate_actions);
      const customBoards = toInt(row.custom_active_boards);
      const viewDetails = toInt(row.view_detail_events);

      const isReturned = after7d > 0;
      if (isReturned) returnedUserCount += 1;

      const weekAgg = weekRetMap.get(row.first_save_week) ?? { mature: 0, returned: 0 };
      weekAgg.mature += 1;
      if (isReturned) weekAgg.returned += 1;
      weekRetMap.set(row.first_save_week, weekAgg);

      let segment: ActionSegmentKey;
      if (!isReturned) {
        segment = 'ONE_OFF';
      } else if (
        openEvents >= 1 &&
        totalSaved > 0 &&
        shoppingCards / totalSaved >= SEGMENT_THRESHOLDS.shopperMinRatio
      ) {
        segment = 'SHOPPER';
      } else if (
        exploreActions + curateActions >= archiveActions ||
        (customBoards >= SEGMENT_THRESHOLDS.curatorMinCustomBoards && viewDetails >= 1)
      ) {
        segment = 'CURATOR';
      } else {
        segment = 'COLLECTOR';
      }

      segBuckets[segment].users += 1;
      segBuckets[segment].totalSaved += totalSaved;
    }

    const retentionEmptyReason =
      matureUserCount > 0
        ? null
        : filters.period === '7d'
          ? '최근 7일에 처음 상품을 저장한 사용자는 아직 7일 경과 모수가 없습니다. 기간을 14일 이상으로 늘려 보세요.'
          : '선택 기간에 첫 저장 후 7일이 경과한 성숙 모수가 없습니다.';

    const allFirstSaveWeekSet = new Set<string>([
      ...weekRetMap.keys(),
      ...unmaturedFirstSaveWeekRows.map((r) => r.first_save_week),
    ]);
    const sortedFirstSaveWeeks = [...allFirstSaveWeekSet].sort();
    const firstSaveWeeks: RetentionFirstSaveWeekRow[] = sortedFirstSaveWeeks.map((weekStart) => {
      const agg = weekRetMap.get(weekStart);
      if (agg && agg.mature > 0) {
        return {
          weekStart,
          rangeLabel: clipWeekRangeLabel(weekStart, win.periodStartDateKst, win.todayKst),
          isMatured: true,
          matureUserCount: agg.mature,
          returnedUserCount: agg.returned,
          returnRatePct: pct(agg.returned, agg.mature),
        };
      }
      return {
        weekStart,
        rangeLabel: clipWeekRangeLabel(weekStart, win.periodStartDateKst, win.todayKst),
        isMatured: false,
        matureUserCount: 0,
        returnedUserCount: 0,
        returnRatePct: null,
      };
    });

    const segmentRows: ActionSegmentRow[] = SEGMENT_META.map((meta) => {
      const bucket = segBuckets[meta.segment];
      return {
        ...meta,
        userCount: bucket.users,
        sharePct: pct(bucket.users, matureUserCount),
        avgSavedCards: bucket.users > 0 ? round1(bucket.totalSaved / bucket.users) : null,
      };
    });

    // --- KPI-04 ---
    const revRow = revisitRateRows[0];
    const matureCardCount = toInt(revRow?.mature_card_count);
    const revisitedCardCount = toInt(revRow?.revisited_card_count);
    const matureRevisitUserCount = toInt(revRow?.mature_user_count);
    const revisitedUserCount = toInt(revRow?.revisited_user_count);
    const revisitEmptyReason =
      matureCardCount > 0
        ? null
        : `선택 기간에 저장 후 ${revisitDays}일이 경과한 성숙 상품 모수가 없습니다. 기간을 늘리거나 재조회 경과일을 줄여 보세요.`;

    const revisitWeeklyMap = new Map(
      revisitWeeklyRowsRaw.map((r) => [r.week_start, toInt(r.event_count)]),
    );
    const totalRevisitEvents = revisitWeeklyRowsRaw.reduce((s, r) => s + toInt(r.event_count), 0);
    const revisitWeeklyEvents: ProductRevisitEventPoint[] = [];
    if (totalRevisitEvents > 0) {
      const firstEventWeek = revisitWeeklyRowsRaw[0]?.week_start ?? win.todayKst;
      const seriesStart = win.periodStartDateKst ?? firstEventWeek;
      for (const weekStart of enumerateIsoWeekStarts(seriesStart, win.todayKst)) {
        revisitWeeklyEvents.push({
          weekStart,
          rangeLabel: clipWeekRangeLabel(weekStart, seriesStart, win.todayKst),
          eventCount: revisitWeeklyMap.get(weekStart) ?? 0,
        });
      }
    }

    // --- KPI-05 ---
    const openRow = openRateLatencyRows[0];
    const savedCardCount = toInt(openRow?.saved_card_count);
    const openedCardCount = toInt(openRow?.opened_card_count);
    const savedUserCount = toInt(openRow?.saved_user_count);
    const openedUserCount = toInt(openRow?.opened_user_count);
    const medianMinutesRaw = toNumOrNull(openRow?.median_minutes);
    const medianMinutes = medianMinutesRaw !== null ? round1(Math.max(0, medianMinutesRaw)) : null;

    const openWeeklyMap = new Map(
      openWeeklyRowsRaw.map((r) => [
        r.week_start,
        { eventCount: toInt(r.event_count), uniqueUsers: toInt(r.unique_users) },
      ]),
    );
    const openWeeklyRows: OriginalOpenSeriesRow[] = [];
    if (openWeeklyRowsRaw.length > 0) {
      const firstOpenWeek = openWeeklyRowsRaw[0]?.week_start ?? win.todayKst;
      const seriesStart = win.periodStartDateKst ?? firstOpenWeek;
      for (const weekStart of enumerateIsoWeekStarts(seriesStart, win.todayKst)) {
        const entry = openWeeklyMap.get(weekStart);
        openWeeklyRows.push({
          weekStart,
          rangeLabel: clipWeekRangeLabel(weekStart, seriesStart, win.todayKst),
          badge: weekBadge(weekStart, win.thisWeekStartKst, win.lastWeekStartKst),
          eventCount: entry?.eventCount ?? 0,
          uniqueUsers: entry?.uniqueUsers ?? 0,
        });
      }
    }

    // --- F-03 Action Mix ---
    const actionMixMap = new Map(
      actionMixRowsRaw.map((r) => [
        r.action_category,
        {
          periodCount: toInt(r.period_count),
          periodUniqueUsers: toInt(r.period_unique_users),
          after7dCount: toInt(r.after7d_count),
        },
      ]),
    );
    const periodTotalEvents = ACTION_CATEGORY_META.reduce(
      (s, m) => s + (actionMixMap.get(m.category)?.periodCount ?? 0),
      0,
    );
    const after7dTotalEvents = ACTION_CATEGORY_META.reduce(
      (s, m) => s + (actionMixMap.get(m.category)?.after7dCount ?? 0),
      0,
    );
    const actionMixCategories: ActionMixCategoryRow[] = ACTION_CATEGORY_META.map((meta) => {
      const row = actionMixMap.get(meta.category);
      const periodCount = row?.periodCount ?? 0;
      const after7dCount = row?.after7dCount ?? 0;
      return {
        ...meta,
        periodCount,
        periodSharePct: pct(periodCount, periodTotalEvents),
        periodUniqueUsers: row?.periodUniqueUsers ?? 0,
        after7dCount,
        after7dSharePct: pct(after7dCount, after7dTotalEvents),
      };
    });

    // --- HYP-01 Multi-Mall ---
    const eligibleMultiMallUsers = multiMallRowsRaw.length;
    const bucketCounts: Record<MultiMallDistributionRow['bucketLabel'], number> = {
      '1곳': 0,
      '2곳': 0,
      '3곳': 0,
      '4곳+': 0,
    };
    let mallCountSum = 0;
    for (const row of multiMallRowsRaw) {
      const mCount = Math.max(1, toInt(row.mall_count));
      mallCountSum += mCount;
      if (mCount === 1) bucketCounts['1곳'] += 1;
      else if (mCount === 2) bucketCounts['2곳'] += 1;
      else if (mCount === 3) bucketCounts['3곳'] += 1;
      else bucketCounts['4곳+'] += 1;
    }
    const twoPlusUserCount = bucketCounts['2곳'] + bucketCounts['3곳'] + bucketCounts['4곳+'];
    const threePlusUserCount = bucketCounts['3곳'] + bucketCounts['4곳+'];

    const multiMallDistribution: MultiMallDistributionRow[] = MULTI_MALL_BUCKETS.map(
      (bucketLabel) => ({
        bucketLabel,
        userCount: bucketCounts[bucketLabel],
        sharePct: pct(bucketCounts[bucketLabel], eligibleMultiMallUsers),
      }),
    );

    // --- HYP-02 Mall Performance, Capture Source, Unsupported Domains ---
    const mallSavedMap = new Map(
      mallSavedRowsRaw.map((r) => [
        r.mall_group,
        { savedCards: toInt(r.saved_cards), openedCards: toInt(r.opened_cards) },
      ]),
    );
    const mallEventMap = new Map(
      mallEventRowsRaw.map((r) => [
        r.mall_group,
        {
          revisitEvents: toInt(r.revisit_events),
          originalOpenEvents: toInt(r.original_open_events),
        },
      ]),
    );
    const mallPerformance: MallPerformanceRow[] = MALL_GROUPS.map((mallGroup) => {
      const saved = mallSavedMap.get(mallGroup);
      const ev = mallEventMap.get(mallGroup);
      const savedCards = saved?.savedCards ?? 0;
      const openedCards = saved?.openedCards ?? 0;
      return {
        mallGroup,
        savedCards,
        revisitEvents: ev?.revisitEvents ?? 0,
        originalOpenEvents: ev?.originalOpenEvents ?? 0,
        originalOpenCtrPct: pct(openedCards, savedCards),
      };
    });

    let clientCountTotal = 0;
    let manualCountTotal = 0;
    const captureWeeklyMap = new Map<string, { clientCount: number; manualCount: number }>();
    for (const r of captureWeeklyRowsRaw) {
      const cc = toInt(r.client_count);
      const mc = toInt(r.manual_count);
      clientCountTotal += cc;
      manualCountTotal += mc;
      captureWeeklyMap.set(r.week_start, { clientCount: cc, manualCount: mc });
    }
    const captureTotalCount = clientCountTotal + manualCountTotal;
    const captureSourceWeekly: CaptureSourceWeeklyPoint[] = [];
    if (captureTotalCount > 0) {
      const seriesStart = win.periodStartDateKst ?? earliestCardDate ?? win.todayKst;
      for (const weekStart of enumerateIsoWeekStarts(seriesStart, win.todayKst)) {
        const entry = captureWeeklyMap.get(weekStart);
        const cc = entry?.clientCount ?? 0;
        const mc = entry?.manualCount ?? 0;
        captureSourceWeekly.push({
          weekStart,
          shortLabel: formatMonthDay(weekStart),
          clientCount: cc,
          manualCount: mc,
          manualSharePct: pct(mc, cc + mc),
        });
      }
    }

    const unsupportedDomains: UnsupportedDomainRow[] = unsupportedDomainRowsRaw.map((row, idx) => ({
      rank: idx + 1,
      normalizedHost: row.normalized_host,
      savedCards: toInt(row.saved_cards),
      uniqueSavers: toInt(row.unique_savers),
    }));

    // --- HYP-03 Funnel ---
    const fCard = funnelCardRows[0];
    const cardTotalBase = toInt(fCard?.total_cards);
    const cardViewed = toInt(fCard?.viewed_cards);
    const cardOpened = toInt(fCard?.opened_cards);
    const cardPurchased = toInt(fCard?.purchased_cards);

    const fUser = funnelUserRows[0];
    const userTotalBase = toInt(fUser?.total_users);
    const userViewed = toInt(fUser?.viewed_users);
    const userOpened = toInt(fUser?.opened_users);
    const userPurchased = toInt(fUser?.purchased_users);

    // --- HYP-04 Context Usage ---
    const ctxCard = contextCardRows[0];
    const memoCards = toInt(ctxCard?.memo_cards);
    const customTagCards = toInt(ctxCard?.custom_tag_cards);
    const multiBoardCards = toInt(ctxCard?.multi_board_cards);
    const customTagUsers = toInt(contextTagUserRows[0]?.custom_tag_users);
    const multiBoardUsers = toInt(contextMultiBoardUserRows[0]?.multi_board_users);

    const payload: DashboardPayload = {
      filters,
      freshness: {
        generatedAtKst: formatKstTimestamp(now),
        dateRangeLabel,
        periodDays,
        dataSource: 'supabase',
      },
      kpi01: {
        snapshot: {
          activeCount,
          withdrawnCount,
          totalCount,
          withdrawnSharePct: pct(withdrawnCount, totalCount),
        },
        newPeriod: {
          currentCount: currentNew,
          previousCount: previousNew,
          deltaPct,
          comparisonLabel,
        },
        dailySeries,
        weeklySeries,
        channels,
      },
      kpi02: {
        latestCompletedWeek,
        periodAverage: {
          totalSavedCards: totalSavedInPeriod,
          equivalentWeeks,
          weeklyEquivalentAverage:
            saveSpanDays > 0 ? Math.round((totalSavedInPeriod * 7) / saveSpanDays) : null,
        },
        activeUserAverage: {
          weekLabel: latestCompletedWeek.rangeLabel,
          totalSavedCards: latestCompletedWeek.totalSavedCards,
          activeUserBase: activeBeforeThisWeek,
          avgPerActiveUser:
            activeBeforeThisWeek > 0
              ? round2(latestCompletedWeek.totalSavedCards / activeBeforeThisWeek)
              : null,
        },
        weeklyRows: saveWeeklyRows,
      },
      kpi03: {
        summary: {
          matureUserCount,
          returnedUserCount,
          returnRatePct: pct(returnedUserCount, matureUserCount),
          emptyReason: retentionEmptyReason,
        },
        firstSaveWeeks,
      },
      kpi04: {
        rate: {
          revisitDays,
          matureCardCount,
          revisitedCardCount,
          cardRatePct: pct(revisitedCardCount, matureCardCount),
          matureUserCount: matureRevisitUserCount,
          revisitedUserCount,
          userRatePct: pct(revisitedUserCount, matureRevisitUserCount),
          emptyReason: revisitEmptyReason,
        },
        totalEvents: totalRevisitEvents,
        weeklyEvents: revisitWeeklyEvents,
      },
      kpi05: {
        rate: {
          savedCardCount,
          openedCardCount,
          cardCtrPct: pct(openedCardCount, savedCardCount),
          savedUserCount,
          openedUserCount,
          userConversionPct: pct(openedUserCount, savedUserCount),
        },
        firstLatency: {
          medianMinutes,
          formattedLabel: formatLatencyMinutes(medianMinutes),
        },
        weeklyRows: openWeeklyRows,
      },
      retention: {
        actionMix: {
          periodTotalEvents,
          after7dTotalEvents,
          categories: actionMixCategories,
        },
        segments: {
          matureUserCount,
          emptyReason: retentionEmptyReason,
          segments: segmentRows,
        },
      },
      hypotheses: {
        multiMallSummary: {
          eligibleUserCount: eligibleMultiMallUsers,
          twoPlusUserCount,
          twoPlusRatePct: pct(twoPlusUserCount, eligibleMultiMallUsers),
          threePlusUserCount,
          threePlusRatePct: pct(threePlusUserCount, eligibleMultiMallUsers),
          avgMallCount:
            eligibleMultiMallUsers > 0 ? round1(mallCountSum / eligibleMultiMallUsers) : null,
        },
        multiMallDistribution,
        funnel: {
          cardTotalBase,
          cardSteps: [
            {
              stepNumber: 1,
              label: '1. 상품 저장',
              count: cardTotalBase,
              conversionPct: cardTotalBase > 0 ? 100 : null,
            },
            {
              stepNumber: 2,
              label: '2. 상품 재조회',
              count: cardViewed,
              conversionPct: pct(cardViewed, cardTotalBase),
            },
            {
              stepNumber: 3,
              label: '3. 원본 쇼핑몰 이동',
              count: cardOpened,
              conversionPct: pct(cardOpened, cardTotalBase),
            },
            {
              stepNumber: 4,
              label: '4. 구매 완료',
              count: cardPurchased,
              conversionPct: pct(cardPurchased, cardTotalBase),
            },
          ],
          userTotalBase,
          userSteps: [
            {
              stepNumber: 1,
              label: '1. 상품 저장',
              count: userTotalBase,
              conversionPct: userTotalBase > 0 ? 100 : null,
            },
            {
              stepNumber: 2,
              label: '2. 상품 재조회',
              count: userViewed,
              conversionPct: pct(userViewed, userTotalBase),
            },
            {
              stepNumber: 3,
              label: '3. 원본 쇼핑몰 이동',
              count: userOpened,
              conversionPct: pct(userOpened, userTotalBase),
            },
            {
              stepNumber: 4,
              label: '4. 구매 완료',
              count: userPurchased,
              conversionPct: pct(userPurchased, userTotalBase),
            },
          ],
        },
        mallPerformance,
        captureSourceShare: {
          clientCount: clientCountTotal,
          clientSharePct: pct(clientCountTotal, captureTotalCount),
          manualCount: manualCountTotal,
          manualSharePct: pct(manualCountTotal, captureTotalCount),
          totalCount: captureTotalCount,
        },
        captureSourceWeekly,
        unsupportedDomains,
        contextUsage: {
          savedCardCount,
          savedUserCount,
          memo: {
            cardCount: memoCards,
            cardRatePct: pct(memoCards, savedCardCount),
          },
          customTag: {
            userCount: customTagUsers,
            userRatePct: pct(customTagUsers, savedUserCount),
            cardCount: customTagCards,
            cardRatePct: pct(customTagCards, savedCardCount),
          },
          multiBoard: {
            userCount: multiBoardUsers,
            userRatePct: pct(multiBoardUsers, savedUserCount),
            cardCount: multiBoardCards,
            cardRatePct: pct(multiBoardCards, savedCardCount),
          },
        },
      },
    };

    // 런타임 계약 검증: SQL 집계 결과가 27개 모델 스키마와 어긋나면 즉시 실패
    return DashboardPayloadSchema.parse(payload);
  }
}

/**
 * 읽기 전용 /api/health 검증기:
 * 1) DB 연결·read_only·statement_timeout 확인
 * 2) information_schema.columns 를 EXPECTED_VIEW_CONTRACTS 와 1:1 대조 (컬럼·순서·타입·PII 차단)
 * 3) 8개 뷰 각각 SELECT 1 ... LIMIT 1 실행 가능 여부 검증
 */
export async function checkPostgresAnalyticsHealth(
  sql: AnalyticsSql,
  now: Date = new Date(),
): Promise<HealthResponse> {
  const startedAt = Date.now();
  try {
    // Run sequentially (no pipelining) for rock-solid Supavisor Transaction Mode (port 6543) compatibility
    const settingsRows = await sql<{ read_only: string; statement_timeout: string }[]>`
      SELECT
        current_setting('default_transaction_read_only') AS read_only,
        current_setting('statement_timeout') AS statement_timeout
    `;

    const colRows = await sql<
      {
        table_name: string;
        column_name: string;
        ordinal_position: number;
        udt_name: string;
      }[]
    >`
      SELECT
        table_name,
        column_name,
        ordinal_position::int AS ordinal_position,
        udt_name
      FROM information_schema.columns
      WHERE table_schema = ${ANALYTICS_SCHEMA_NAME}
      ORDER BY table_name ASC, ordinal_position ASC
    `;

    const normalizedRows: ActualViewColumnRow[] = colRows.map((r) => ({
      table_name: r.table_name,
      column_name: r.column_name,
      ordinal_position: Number(r.ordinal_position),
      udt_name: r.udt_name,
    }));

    const diff = diffViewContract(normalizedRows);
    const missingSet = new Set(diff.missingViews);
    const verifiedSet = new Set(diff.verifiedViews);
    const probeFailures: string[] = [];

    // 정적 화이트리스트 8개 뷰에 대한 실행 가능 여부 프로브
    const probes: readonly [string, () => Promise<unknown>][] = [
      ['v_users', () => sql`SELECT 1 FROM ziper_analytics.v_users LIMIT 1`],
      ['v_product_cards', () => sql`SELECT 1 FROM ziper_analytics.v_product_cards LIMIT 1`],
      ['v_user_card_events', () => sql`SELECT 1 FROM ziper_analytics.v_user_card_events LIMIT 1`],
      ['v_product_boards', () => sql`SELECT 1 FROM ziper_analytics.v_product_boards LIMIT 1`],
      ['v_product_board_cards', () => sql`SELECT 1 FROM ziper_analytics.v_product_board_cards LIMIT 1`],
      ['v_tags', () => sql`SELECT 1 FROM ziper_analytics.v_tags LIMIT 1`],
      ['v_product_card_tags', () => sql`SELECT 1 FROM ziper_analytics.v_product_card_tags LIMIT 1`],
      ['v_user_actions', () => sql`SELECT 1 FROM ziper_analytics.v_user_actions LIMIT 1`],
    ];

    let fastProbeSucceeded = false;
    if (missingSet.size === 0) {
      try {
        await sql`
          SELECT
            EXISTS(SELECT 1 FROM ziper_analytics.v_users LIMIT 1) AS p1,
            EXISTS(SELECT 1 FROM ziper_analytics.v_product_cards LIMIT 1) AS p2,
            EXISTS(SELECT 1 FROM ziper_analytics.v_user_card_events LIMIT 1) AS p3,
            EXISTS(SELECT 1 FROM ziper_analytics.v_product_boards LIMIT 1) AS p4,
            EXISTS(SELECT 1 FROM ziper_analytics.v_product_board_cards LIMIT 1) AS p5,
            EXISTS(SELECT 1 FROM ziper_analytics.v_tags LIMIT 1) AS p6,
            EXISTS(SELECT 1 FROM ziper_analytics.v_product_card_tags LIMIT 1) AS p7,
            EXISTS(SELECT 1 FROM ziper_analytics.v_user_actions LIMIT 1) AS p8
        `;
        fastProbeSucceeded = true;
      } catch {
        fastProbeSucceeded = false;
      }
    }

    if (!fastProbeSucceeded) {
      for (const [viewName, runProbe] of probes) {
        if (missingSet.has(viewName)) {
          continue;
        }
        try {
          await runProbe();
        } catch {
          verifiedSet.delete(viewName);
          probeFailures.push(`${viewName}: SELECT probe failed`);
        }
      }
    }

    const readOnlyEnforced = settingsRows[0]?.read_only === 'on';
    const statementTimeout = settingsRows[0]?.statement_timeout ?? null;
    const timeoutEnforced = isStatementTimeoutWithinContract(statementTimeout);
    const columnMismatches = [...diff.columnMismatches, ...probeFailures];
    const schemaContractValid = diff.valid && probeFailures.length === 0;
    const ok = schemaContractValid && readOnlyEnforced && timeoutEnforced;

    return HealthResponseSchema.parse({
      status: ok ? 'ok' : 'error',
      checkedAtKst: formatKstTimestamp(now),
      dataSource: 'supabase',
      database: {
        reachable: true,
        readOnlyEnforced,
        statementTimeout,
        latencyMs: Date.now() - startedAt,
      },
      views: {
        expectedCount: EXPECTED_VIEW_CONTRACTS.length as 8,
        verifiedCount: verifiedSet.size,
        schemaContractValid,
        missingViews: diff.missingViews,
        unexpectedViews: diff.unexpectedViews,
        columnMismatches,
        piiViolations: diff.piiViolations,
      },
    });
  } catch {
    return HealthResponseSchema.parse({
      status: 'error',
      checkedAtKst: formatKstTimestamp(now),
      dataSource: 'supabase',
      database: {
        reachable: false,
        readOnlyEnforced: null,
        statementTimeout: null,
        latencyMs: Date.now() - startedAt,
      },
      views: {
        expectedCount: EXPECTED_VIEW_CONTRACTS.length as 8,
        verifiedCount: 0,
        schemaContractValid: false,
        missingViews: EXPECTED_VIEW_CONTRACTS.map((v) => v.viewName),
        unexpectedViews: [],
        columnMismatches: ['database connection or metadata query failed'],
        piiViolations: [],
      },
    });
  }
}
