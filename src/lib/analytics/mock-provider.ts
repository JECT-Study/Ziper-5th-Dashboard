import type { DashboardFilters, PeriodPreset } from '@/lib/filters';
import type {
  ActionMixData,
  ActionSegmentData,
  DashboardDataProvider,
  DashboardPayload,
  ProductRevisitRate,
  RetentionFirstSaveWeekRow,
  RetentionSummary,
  SaveWeeklyRow,
  SignupSeriesPoint,
} from '@/lib/analytics/types';

const PERIOD_META: Record<
  PeriodPreset,
  {
    dateRangeLabel: string;
    days: number;
    scale: number;
    prevLabel: string | null;
  }
> = {
  '7d': { dateRangeLabel: '2026.12.07 – 12.13', days: 7, scale: 0.27, prevLabel: '직전 7일' },
  '14d': { dateRangeLabel: '2026.11.30 – 12.13', days: 14, scale: 0.52, prevLabel: '직전 14일' },
  '30d': { dateRangeLabel: '2026.11.14 – 12.13', days: 30, scale: 1.0, prevLabel: '직전 30일' },
  '90d': { dateRangeLabel: '2026.09.15 – 12.13', days: 90, scale: 2.65, prevLabel: '직전 90일' },
  all: { dateRangeLabel: '2026.06.01 – 12.13', days: 196, scale: 4.1, prevLabel: null },
};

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

function scaleCount(base: number, factor: number): number {
  return Math.max(0, Math.round(base * factor));
}

function buildDailySignupSeries(
  period: PeriodPreset,
  activeTotal: number,
  newCount: number,
): readonly SignupSeriesPoint[] {
  const days = period === '7d' ? 7 : period === '14d' ? 14 : 14;
  const startBase = Math.max(0, activeTotal - newCount);
  const points: SignupSeriesPoint[] = [];
  let running = startBase;

  for (let i = 0; i < days; i += 1) {
    const dayNum = 13 - (days - 1 - i);
    const bucketKey =
      dayNum <= 0
        ? `2026-11-${String(30 + dayNum).padStart(2, '0')}`
        : `2026-12-${String(dayNum).padStart(2, '0')}`;
    const label = dayNum <= 0 ? `11.${30 + dayNum}` : `12.${String(dayNum).padStart(2, '0')}`;
    const dailyNew =
      i === days - 1
        ? Math.max(0, activeTotal - running)
        : Math.max(1, Math.round((newCount / days) * (0.8 + ((i * 3) % 5) * 0.1)));
    running = Math.min(activeTotal, running + dailyNew);
    points.push({
      bucketKey,
      label,
      activeCumulativeProxy: running,
      newSignups: dailyNew,
    });
  }
  return points;
}

function buildWeeklySignupSeries(
  period: PeriodPreset,
  activeTotal: number,
  testBoost: number,
): readonly SignupSeriesPoint[] {
  const base30d: SignupSeriesPoint[] = [
    { bucketKey: '2026-11-09', label: '11.14–15', activeCumulativeProxy: 1122, newSignups: 24 },
    { bucketKey: '2026-11-16', label: '11.16–22', activeCumulativeProxy: 1164, newSignups: 42 },
    { bucketKey: '2026-11-23', label: '11.23–29', activeCumulativeProxy: 1212, newSignups: 48 },
    { bucketKey: '2026-11-30', label: '11.30–12.06', activeCumulativeProxy: 1254, newSignups: 42 },
    { bucketKey: '2026-12-07', label: '12.07–13', activeCumulativeProxy: 1284, newSignups: 30 },
  ];

  const adjusted = base30d.map((p, idx) => ({
    ...p,
    activeCumulativeProxy: p.activeCumulativeProxy + Math.round((testBoost * (idx + 1)) / 5),
    newSignups: p.newSignups + (idx === 4 ? Math.min(2, testBoost) : 0),
  }));

  if (period === '7d') return adjusted.slice(-2);
  if (period === '14d') return adjusted.slice(-3);
  if (period === '30d') return adjusted;

  const earlierWeeks: SignupSeriesPoint[] = [
    { bucketKey: '2026-09-21', label: '09.21–27', activeCumulativeProxy: 690, newSignups: 68 },
    { bucketKey: '2026-10-05', label: '10.05–11', activeCumulativeProxy: 810, newSignups: 74 },
    { bucketKey: '2026-10-19', label: '10.19–25', activeCumulativeProxy: 940, newSignups: 79 },
    { bucketKey: '2026-11-02', label: '11.02–08', activeCumulativeProxy: 1056, newSignups: 66 },
  ];

  const combined = [...earlierWeeks, ...adjusted];
  combined[combined.length - 1] = {
    ...combined[combined.length - 1],
    activeCumulativeProxy: activeTotal,
  };
  return combined;
}

function buildSaveWeeklyRows(period: PeriodPreset, testFactor: number): SaveWeeklyRow[] {
  const raw30dAsc: SaveWeeklyRow[] = [
    {
      weekStart: '2026-11-09',
      rangeLabel: '11.14–15',
      badge: null,
      isCompleteWeek: false,
      totalSavedCards: scaleCount(140, testFactor),
      activeSavers: scaleCount(40, testFactor),
      avgPerSaver: 3.5,
    },
    {
      weekStart: '2026-11-16',
      rangeLabel: '11.16–22',
      badge: null,
      isCompleteWeek: true,
      totalSavedCards: scaleCount(546, testFactor),
      activeSavers: scaleCount(140, testFactor),
      avgPerSaver: 3.9,
    },
    {
      weekStart: '2026-11-23',
      rangeLabel: '11.23–29',
      badge: null,
      isCompleteWeek: true,
      totalSavedCards: scaleCount(651, testFactor),
      activeSavers: scaleCount(163, testFactor),
      avgPerSaver: 4.0,
    },
    {
      weekStart: '2026-11-30',
      rangeLabel: '11.30–12.06',
      badge: 'last-week',
      isCompleteWeek: true,
      totalSavedCards: scaleCount(756, testFactor),
      activeSavers: scaleCount(180, testFactor),
      avgPerSaver: 4.2,
    },
    {
      weekStart: '2026-12-07',
      rangeLabel: '12.07–13',
      badge: 'this-week',
      isCompleteWeek: false,
      totalSavedCards: scaleCount(387, testFactor),
      activeSavers: scaleCount(105, testFactor),
      avgPerSaver: 3.7,
    },
  ];

  const base30dAsc: SaveWeeklyRow[] = raw30dAsc.map((row) => ({
    ...row,
    avgPerSaver: row.activeSavers > 0 ? round1(row.totalSavedCards / row.activeSavers) : null,
  }));

  if (period === '7d') return base30dAsc.slice(-2);
  if (period === '14d') return base30dAsc.slice(-3);
  if (period === '30d') return base30dAsc;

  const olderAsc: SaveWeeklyRow[] = [
    {
      weekStart: '2026-10-19',
      rangeLabel: '10.19–25',
      badge: null,
      isCompleteWeek: true,
      totalSavedCards: scaleCount(438, testFactor),
      activeSavers: scaleCount(118, testFactor),
      avgPerSaver: 3.7,
    },
    {
      weekStart: '2026-11-02',
      rangeLabel: '11.02–08',
      badge: null,
      isCompleteWeek: true,
      totalSavedCards: scaleCount(492, testFactor),
      activeSavers: scaleCount(130, testFactor),
      avgPerSaver: 3.8,
    },
  ];
  return [...olderAsc, ...base30dAsc];
}

function buildRetentionData(
  period: PeriodPreset,
  testFactor: number,
): {
  summary: RetentionSummary;
  firstSaveWeeks: RetentionFirstSaveWeekRow[];
} {
  // Q1 확정: period = 7d 의 첫 저장자는 아직 7일이 경과하지 않아 성숙 모수 0명
  if (period === '7d') {
    return {
      summary: {
        matureUserCount: 0,
        returnedUserCount: 0,
        returnRatePct: null,
        emptyReason:
          '최근 7일에 처음 상품을 저장한 사용자는 아직 7일 경과 모수가 없습니다. 기간을 14일 이상으로 늘려 보세요.',
      },
      firstSaveWeeks: [
        {
          weekStart: '2026-12-07',
          rangeLabel: '12.07–13',
          isMatured: false,
          matureUserCount: 0,
          returnedUserCount: 0,
          returnRatePct: null,
        },
      ],
    };
  }

  const base30dWeeks: RetentionFirstSaveWeekRow[] = [
    {
      weekStart: '2026-11-09',
      rangeLabel: '11.14–15',
      isMatured: true,
      matureUserCount: scaleCount(55, testFactor),
      returnedUserCount: scaleCount(22, testFactor),
      returnRatePct: 40.0,
    },
    {
      weekStart: '2026-11-16',
      rangeLabel: '11.16–22',
      isMatured: true,
      matureUserCount: scaleCount(135, testFactor),
      returnedUserCount: scaleCount(53, testFactor),
      returnRatePct: 39.3,
    },
    {
      weekStart: '2026-11-23',
      rangeLabel: '11.23–29',
      isMatured: true,
      matureUserCount: scaleCount(150, testFactor),
      returnedUserCount: scaleCount(62, testFactor),
      returnRatePct: 41.3,
    },
    {
      weekStart: '2026-11-30',
      rangeLabel: '11.30–12.06',
      isMatured: true,
      matureUserCount: scaleCount(140, testFactor),
      returnedUserCount: scaleCount(48, testFactor),
      returnRatePct: 34.3,
    },
    {
      weekStart: '2026-12-07',
      rangeLabel: '12.07–13',
      isMatured: false,
      matureUserCount: 0,
      returnedUserCount: 0,
      returnRatePct: null,
    },
  ].map((w) => ({
    ...w,
    returnRatePct: w.isMatured ? pct(w.returnedUserCount, w.matureUserCount) : null,
  }));

  const selectedWeeks =
    period === '14d'
      ? base30dWeeks.slice(-2)
      : period === '30d'
        ? base30dWeeks
        : [
            {
              weekStart: '2026-10-19',
              rangeLabel: '10.19–25',
              isMatured: true,
              matureUserCount: scaleCount(160, testFactor),
              returnedUserCount: scaleCount(66, testFactor),
              returnRatePct: 41.3,
            },
            {
              weekStart: '2026-11-02',
              rangeLabel: '11.02–08',
              isMatured: true,
              matureUserCount: scaleCount(172, testFactor),
              returnedUserCount: scaleCount(69, testFactor),
              returnRatePct: 40.1,
            },
            ...base30dWeeks,
          ];

  const matureUserCount = selectedWeeks.reduce((acc, w) => acc + w.matureUserCount, 0);
  const returnedUserCount = selectedWeeks.reduce((acc, w) => acc + w.returnedUserCount, 0);

  return {
    summary: {
      matureUserCount,
      returnedUserCount,
      returnRatePct: pct(returnedUserCount, matureUserCount),
      emptyReason: null,
    },
    firstSaveWeeks: selectedWeeks,
  };
}

function buildRevisitRate(
  filters: DashboardFilters,
  periodDays: number,
  testFactor: number,
): ProductRevisitRate {
  // Q1 확정: period <= revisitDays 조합에서는 선택 기간 저장 상품 중 N일 경과 성숙 모수가 0개
  if (filters.period !== 'all' && periodDays <= filters.revisitDays) {
    return {
      revisitDays: filters.revisitDays,
      matureCardCount: 0,
      revisitedCardCount: 0,
      cardRatePct: null,
      matureUserCount: 0,
      revisitedUserCount: 0,
      userRatePct: null,
      emptyReason: `최근 ${periodDays}일에 저장한 상품은 아직 ${filters.revisitDays}일 경과 모수가 없습니다. 기간을 늘리거나 재조회 경과일을 줄여 보세요.`,
    };
  }

  const periodScale = PERIOD_META[filters.period].scale;
  // revisitDays 별 성숙 모수 및 재조회율 조정 (14일/30d 기준 ui.pen 시안과 정확히 일치: 180/1500=12.0%, 110/650=16.9%)
  const byDays: Record<number, { matureCards: number; revCards: number; matureUsers: number; revUsers: number }> = {
    1: { matureCards: 2340, revCards: 655, matureUsers: 920, revUsers: 368 },
    3: { matureCards: 2120, revCards: 466, matureUsers: 845, revUsers: 287 },
    7: { matureCards: 1890, revCards: 318, matureUsers: 760, revUsers: 196 },
    14: { matureCards: 1500, revCards: 180, matureUsers: 650, revUsers: 110 },
  };
  const preset = byDays[filters.revisitDays] ?? byDays[7];
  const factor = periodScale * testFactor;

  const matureCardCount = scaleCount(preset.matureCards, factor);
  const revisitedCardCount = Math.min(matureCardCount, scaleCount(preset.revCards, factor));
  const matureUserCount = scaleCount(preset.matureUsers, factor);
  const revisitedUserCount = Math.min(matureUserCount, scaleCount(preset.revUsers, factor));

  return {
    revisitDays: filters.revisitDays,
    matureCardCount,
    revisitedCardCount,
    cardRatePct: pct(revisitedCardCount, matureCardCount),
    matureUserCount,
    revisitedUserCount,
    userRatePct: pct(revisitedUserCount, matureUserCount),
    emptyReason: null,
  };
}

function buildActionMix(period: PeriodPreset, testFactor: number): ActionMixData {
  // Q5 확정: 두 비교 집단 모두 선택 period의 action_at 기준 (7d에서도 7일+ 활동이 잡힘)
  const scale = PERIOD_META[period].scale * testFactor;

  const raw = [
    {
      category: 'ARCHIVE' as const,
      label: '상품 저장',
      colorVar: 'var(--ziper-halo-series-save)',
      pCount: scaleCount(2480, scale),
      pUsers: scaleCount(960, Math.sqrt(scale)),
      a7Count: scaleCount(470, scale),
    },
    {
      category: 'EXPLORE' as const,
      label: '상품 다시 보기',
      colorVar: 'var(--primary)',
      pCount: scaleCount(1403, scale),
      pUsers: scaleCount(581, Math.sqrt(scale)),
      a7Count: scaleCount(450, scale),
    },
    {
      category: 'SHOPPING' as const,
      label: '원본 쇼핑몰 이동',
      colorVar: 'var(--ziper-halo-series-click)',
      pCount: scaleCount(500, scale),
      pUsers: scaleCount(228, Math.sqrt(scale)),
      a7Count: scaleCount(200, scale),
    },
    {
      category: 'CURATE' as const,
      label: '보드·태그 정리',
      colorVar: 'var(--ziper-halo-series-organize)',
      pCount: scaleCount(537, scale),
      pUsers: scaleCount(244, Math.sqrt(scale)),
      a7Count: scaleCount(280, scale),
    },
  ];

  const periodTotalEvents = raw.reduce((s, r) => s + r.pCount, 0);
  const after7dTotalEvents = raw.reduce((s, r) => s + r.a7Count, 0);

  return {
    periodTotalEvents,
    after7dTotalEvents,
    categories: raw.map((r) => ({
      category: r.category,
      label: r.label,
      colorVar: r.colorVar,
      periodCount: r.pCount,
      periodSharePct: pct(r.pCount, periodTotalEvents),
      periodUniqueUsers: r.pUsers,
      after7dCount: r.a7Count,
      after7dSharePct: pct(r.a7Count, after7dTotalEvents),
    })),
  };
}

function buildActionSegments(
  matureUserCount: number,
  returnedUserCount: number,
  emptyReason: string | null,
): ActionSegmentData {
  if (matureUserCount <= 0) {
    return {
      matureUserCount: 0,
      emptyReason:
        emptyReason ??
        '선택 기간에 첫 저장 후 7일이 지난 사용자가 아직 없습니다. 기간을 14일 이상으로 늘려 보세요.',
      segments: [
        {
          segment: 'ONE_OFF',
          label: '1회성 이탈형',
          ruleDescription: '첫 저장 후 7일이 지난 뒤 기록된 행동 없음',
          colorVar: 'var(--secondary)',
          userCount: 0,
          sharePct: null,
          avgSavedCards: null,
        },
        {
          segment: 'SHOPPER',
          label: '쇼핑 전환형',
          ruleDescription: '원본 이동 1회 이상 · 이동 또는 구매 상품이 전체 저장의 30% 이상',
          colorVar: 'var(--ziper-halo-series-click)',
          userCount: 0,
          sharePct: null,
          avgSavedCards: null,
        },
        {
          segment: 'CURATOR',
          label: '큐레이션·비교형',
          ruleDescription:
            '탐색·정리 건수가 저장 건수 이상이거나, 직접 만든 활성 보드 2개 이상 보유 + 재조회 1회 이상',
          colorVar: 'var(--ziper-halo-series-organize)',
          userCount: 0,
          sharePct: null,
          avgSavedCards: null,
        },
        {
          segment: 'COLLECTOR',
          label: '수집형',
          ruleDescription: '7일 이후 활동했지만 위 유형에 속하지 않음 (저장 중심)',
          colorVar: 'var(--primary)',
          userCount: 0,
          sharePct: null,
          avgSavedCards: null,
        },
      ],
    };
  }

  const oneOffCount = Math.max(0, matureUserCount - returnedUserCount);
  const shopperCount = Math.round(returnedUserCount * (68 / 185));
  const curatorCount = Math.round(returnedUserCount * (54 / 185));
  const collectorCount = Math.max(0, returnedUserCount - shopperCount - curatorCount);

  return {
    matureUserCount,
    emptyReason: null,
    segments: [
      {
        segment: 'ONE_OFF',
        label: '1회성 이탈형',
        ruleDescription: '첫 저장 후 7일이 지난 뒤 기록된 행동 없음',
        colorVar: 'var(--secondary)',
        userCount: oneOffCount,
        sharePct: pct(oneOffCount, matureUserCount),
        avgSavedCards: 2.0,
      },
      {
        segment: 'SHOPPER',
        label: '쇼핑 전환형',
        ruleDescription: '원본 이동 1회 이상 · 이동 또는 구매 상품이 전체 저장의 30% 이상',
        colorVar: 'var(--ziper-halo-series-click)',
        userCount: shopperCount,
        sharePct: pct(shopperCount, matureUserCount),
        avgSavedCards: 6.8,
      },
      {
        segment: 'CURATOR',
        label: '큐레이션·비교형',
        ruleDescription: '탐색·정리 건수가 저장 건수 이상이거나, 직접 만든 활성 보드 2개 이상 보유 + 재조회 1회 이상',
        colorVar: 'var(--ziper-halo-series-organize)',
        userCount: curatorCount,
        sharePct: pct(curatorCount, matureUserCount),
        avgSavedCards: 7.4,
      },
      {
        segment: 'COLLECTOR',
        label: '수집형',
        ruleDescription: '7일 이후 활동했지만 위 유형에 속하지 않음 (저장 중심)',
        colorVar: 'var(--primary)',
        userCount: collectorCount,
        sharePct: pct(collectorCount, matureUserCount),
        avgSavedCards: 5.9,
      },
    ],
  };
}

export class MockDashboardDataProvider implements DashboardDataProvider {
  async getDashboardPayload(filters: DashboardFilters): Promise<DashboardPayload> {
    const meta = PERIOD_META[filters.period];
    const testBoostUsers = filters.excludeTest ? 0 : 7;
    const testFactor = filters.excludeTest ? 1 : 1.035;
    const periodScale = meta.scale * testFactor;

    // KPI-01
    const activeCount = 1284 + testBoostUsers;
    const withdrawnCount = 42;
    const totalCount = activeCount + withdrawnCount;
    const currentNew =
      filters.period === 'all'
        ? totalCount
        : scaleCount(186, periodScale);
    const previousNew =
      meta.prevLabel === null ? null : Math.max(1, scaleCount(150, periodScale));
    const deltaPct =
      previousNew === null ? null : round1(((currentNew - previousNew) / previousNew) * 100);
    const comparisonLabel =
      previousNew === null || deltaPct === null
        ? '전체 기간 누적 · 비교 기간 없음'
        : `${meta.prevLabel} ${previousNew.toLocaleString()}명 대비 ${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%`;

    const kakao = Math.round(totalCount * 0.54);
    const naver = Math.round(totalCount * 0.21);
    const apple = Math.round(totalCount * 0.16);
    const email = Math.max(0, totalCount - kakao - naver - apple);

    // KPI-02
    const weeklyRows = buildSaveWeeklyRows(filters.period, testFactor);
    // Q6 ②-A: 대표값은 period와 무관하게 항상 직전 완료 ISO 주(2026-11-30~12-06) 고정 스냅샷
    const latestCompletedWeek: SaveWeeklyRow = {
      weekStart: '2026-11-30',
      rangeLabel: '11.30–12.06',
      badge: 'last-week',
      isCompleteWeek: true,
      totalSavedCards: scaleCount(756, testFactor),
      activeSavers: scaleCount(180, testFactor),
      avgPerSaver: round1(scaleCount(756, testFactor) / scaleCount(180, testFactor)),
    };
    const totalSavedInPeriod =
      filters.period === '30d'
        ? scaleCount(2480, testFactor)
        : scaleCount(2480, periodScale);
    const equivalentWeeks = round2(meta.days / 7);
    const activeUserBaseLastWeek = 1250 + testBoostUsers;

    // KPI-03
    const retentionCore = buildRetentionData(filters.period, testFactor);

    // KPI-04
    const revisitRate = buildRevisitRate(filters, meta.days, testFactor);
    const revisitEventScale =
      (filters.revisitDays === 1
        ? 1.9
        : filters.revisitDays === 3
          ? 1.45
          : filters.revisitDays === 7
            ? 1.18
            : 1.0) * testFactor;
    const baseRevisitEvents = [
      { weekStart: '2026-11-09', rangeLabel: '11.14–15', eventCount: scaleCount(12, revisitEventScale) },
      { weekStart: '2026-11-16', rangeLabel: '11.16–22', eventCount: scaleCount(39, revisitEventScale) },
      { weekStart: '2026-11-23', rangeLabel: '11.23–29', eventCount: scaleCount(54, revisitEventScale) },
      { weekStart: '2026-11-30', rangeLabel: '11.30–12.06', eventCount: scaleCount(62, revisitEventScale) },
      { weekStart: '2026-12-07', rangeLabel: '12.07–13', eventCount: scaleCount(53, revisitEventScale) },
    ];
    const weeklyEvents =
      filters.period === '7d'
        ? baseRevisitEvents.slice(-2)
        : filters.period === '14d'
          ? baseRevisitEvents.slice(-3)
          : baseRevisitEvents;
    const totalRevisitEvents = weeklyEvents.reduce((s, r) => s + r.eventCount, 0);

    // KPI-05
    const savedUserCount =
      filters.period === '30d'
        ? scaleCount(960, testFactor)
        : scaleCount(960, Math.pow(meta.scale, 0.75) * testFactor);
    const openedCardCount = scaleCount(424, periodScale);
    const openedUserCount = Math.min(savedUserCount, scaleCount(228, Math.pow(meta.scale, 0.75) * testFactor));
    const openWeeklyBaseAsc = [
      { weekStart: '2026-11-09', rangeLabel: '11.14–15', badge: null, eventCount: scaleCount(36, testFactor), uniqueUsers: scaleCount(32, testFactor) },
      { weekStart: '2026-11-16', rangeLabel: '11.16–22', badge: null, eventCount: scaleCount(109, testFactor), uniqueUsers: scaleCount(72, testFactor) },
      { weekStart: '2026-11-23', rangeLabel: '11.23–29', badge: null, eventCount: scaleCount(124, testFactor), uniqueUsers: scaleCount(81, testFactor) },
      { weekStart: '2026-11-30', rangeLabel: '11.30–12.06', badge: 'last-week' as const, eventCount: scaleCount(138, testFactor), uniqueUsers: scaleCount(90, testFactor) },
      { weekStart: '2026-12-07', rangeLabel: '12.07–13', badge: 'this-week' as const, eventCount: scaleCount(93, testFactor), uniqueUsers: scaleCount(66, testFactor) },
    ];
    const openWeeklyRows =
      filters.period === '7d'
        ? openWeeklyBaseAsc.slice(-2)
        : filters.period === '14d'
          ? openWeeklyBaseAsc.slice(-3)
          : openWeeklyBaseAsc;

    // F-03
    const actionMix = buildActionMix(filters.period, testFactor);
    const segments = buildActionSegments(
      retentionCore.summary.matureUserCount,
      retentionCore.summary.returnedUserCount,
      retentionCore.summary.emptyReason,
    );

    // HYP-01
    const eligibleMultiMallUsers = Math.min(savedUserCount, Math.round(savedUserCount * (640 / 960)));
    const mall1 = Math.round(eligibleMultiMallUsers * 0.5594);
    const mall2 = Math.round(eligibleMultiMallUsers * 0.2594);
    const mall3 = Math.round(eligibleMultiMallUsers * 0.1203);
    const mall4 = Math.max(0, eligibleMultiMallUsers - mall1 - mall2 - mall3);
    const twoPlus = mall2 + mall3 + mall4;
    const threePlus = mall3 + mall4;

    // HYP-02
    const musinsaSaved = Math.round(totalSavedInPeriod * (860 / 2480));
    const zigzagSaved = Math.round(totalSavedInPeriod * (560 / 2480));
    const ablySaved = Math.round(totalSavedInPeriod * (480 / 2480));
    const otherSaved = Math.max(0, totalSavedInPeriod - musinsaSaved - zigzagSaved - ablySaved);

    const clientCount = Math.round(totalSavedInPeriod * 0.71);
    const manualCount = Math.max(0, totalSavedInPeriod - clientCount);

    const captureWeeklyBase = [
      { weekStart: '2026-11-09', shortLabel: '11.14', clientCount: scaleCount(99, testFactor), manualCount: scaleCount(41, testFactor), manualSharePct: 29.3 },
      { weekStart: '2026-11-16', shortLabel: '11.16', clientCount: scaleCount(380, testFactor), manualCount: scaleCount(166, testFactor), manualSharePct: 30.4 },
      { weekStart: '2026-11-23', shortLabel: '11.23', clientCount: scaleCount(469, testFactor), manualCount: scaleCount(182, testFactor), manualSharePct: 28.0 },
      { weekStart: '2026-11-30', shortLabel: '11.30', clientCount: scaleCount(545, testFactor), manualCount: scaleCount(211, testFactor), manualSharePct: 27.9 },
      { weekStart: '2026-12-07', shortLabel: '12.07', clientCount: scaleCount(268, testFactor), manualCount: scaleCount(119, testFactor), manualSharePct: 30.7 },
    ];
    const captureSourceWeekly =
      filters.period === '7d'
        ? captureWeeklyBase.slice(-2)
        : filters.period === '14d'
          ? captureWeeklyBase.slice(-3)
          : captureWeeklyBase;

    const unsupportedRaw = [
      ['29cm.co.kr', 126, 98],
      ['wconcept.co.kr', 94, 74],
      ['coupang.com', 67, 55],
      ['kream.co.kr', 51, 42],
      ['ssg.com', 42, 38],
      ['ohou.se', 36, 31],
      ['lookpin.co.kr', 29, 24],
      ['hiver.co.kr', 24, 20],
      ['brandi.co.kr', 19, 17],
      ['8seconds.co.kr', 16, 14],
    ] as const;

    // HYP-03 Funnel
    const viewedCards = Math.round(totalSavedInPeriod * 0.485);
    const purchasedCards = Math.round(totalSavedInPeriod * 0.027);
    const viewedUsers = Math.round(savedUserCount * 0.605);
    const purchasedUsers = Math.round(savedUserCount * 0.046);

    // HYP-04 Context
    const memoCards = Math.round(totalSavedInPeriod * 0.22);
    const tagUsers = Math.round(savedUserCount * 0.18);
    const tagCards = Math.round(totalSavedInPeriod * 0.14);
    const multiBoardUsers = Math.round(savedUserCount * 0.12);
    const multiBoardCards = Math.round(totalSavedInPeriod * 0.08);

    return {
      filters,
      freshness: {
        generatedAtKst: '2026.12.13 14:32',
        dateRangeLabel: meta.dateRangeLabel,
        periodDays: meta.days,
        dataSource: 'mock',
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
        dailySeries: buildDailySignupSeries(filters.period, activeCount, currentNew),
        weeklySeries: buildWeeklySignupSeries(filters.period, activeCount, testBoostUsers),
        channels: [
          { provider: 'KAKAO', label: '카카오', count: kakao, sharePct: pct(kakao, totalCount) },
          { provider: 'NAVER', label: '네이버', count: naver, sharePct: pct(naver, totalCount) },
          { provider: 'APPLE', label: '애플', count: apple, sharePct: pct(apple, totalCount) },
          { provider: 'EMAIL', label: '이메일', count: email, sharePct: pct(email, totalCount) },
        ],
      },
      kpi02: {
        latestCompletedWeek,
        periodAverage: {
          totalSavedCards: totalSavedInPeriod,
          equivalentWeeks,
          weeklyEquivalentAverage:
            meta.days > 0 ? Math.round((totalSavedInPeriod * 7) / meta.days) : null,
        },
        activeUserAverage: {
          weekLabel: latestCompletedWeek.rangeLabel,
          totalSavedCards: latestCompletedWeek.totalSavedCards,
          activeUserBase: activeUserBaseLastWeek,
          avgPerActiveUser:
            activeUserBaseLastWeek > 0
              ? round2(latestCompletedWeek.totalSavedCards / activeUserBaseLastWeek)
              : null,
        },
        weeklyRows,
      },
      kpi03: retentionCore,
      kpi04: {
        rate: revisitRate,
        totalEvents: totalRevisitEvents,
        weeklyEvents,
      },
      kpi05: {
        rate: {
          savedCardCount: totalSavedInPeriod,
          openedCardCount,
          cardCtrPct: pct(openedCardCount, totalSavedInPeriod),
          savedUserCount,
          openedUserCount,
          userConversionPct: pct(openedUserCount, savedUserCount),
        },
        firstLatency: {
          medianMinutes: totalSavedInPeriod > 0 ? 54 * 60 : null,
          formattedLabel: totalSavedInPeriod > 0 ? '2일 6시간' : null,
        },
        weeklyRows: openWeeklyRows,
      },
      retention: {
        actionMix,
        segments,
      },
      hypotheses: {
        multiMallSummary: {
          eligibleUserCount: eligibleMultiMallUsers,
          twoPlusUserCount: twoPlus,
          twoPlusRatePct: pct(twoPlus, eligibleMultiMallUsers),
          threePlusUserCount: threePlus,
          threePlusRatePct: pct(threePlus, eligibleMultiMallUsers),
          avgMallCount: eligibleMultiMallUsers > 0 ? 1.7 : null,
        },
        multiMallDistribution: [
          { bucketLabel: '1곳', userCount: mall1, sharePct: pct(mall1, eligibleMultiMallUsers) },
          { bucketLabel: '2곳', userCount: mall2, sharePct: pct(mall2, eligibleMultiMallUsers) },
          { bucketLabel: '3곳', userCount: mall3, sharePct: pct(mall3, eligibleMultiMallUsers) },
          { bucketLabel: '4곳+', userCount: mall4, sharePct: pct(mall4, eligibleMultiMallUsers) },
        ],
        funnel: {
          cardTotalBase: totalSavedInPeriod,
          cardSteps: [
            { stepNumber: 1, label: '1. 상품 저장', count: totalSavedInPeriod, conversionPct: totalSavedInPeriod > 0 ? 100 : null },
            { stepNumber: 2, label: '2. 상품 재조회', count: viewedCards, conversionPct: pct(viewedCards, totalSavedInPeriod) },
            { stepNumber: 3, label: '3. 원본 쇼핑몰 이동', count: openedCardCount, conversionPct: pct(openedCardCount, totalSavedInPeriod) },
            { stepNumber: 4, label: '4. 구매 완료', count: purchasedCards, conversionPct: pct(purchasedCards, totalSavedInPeriod) },
          ],
          userTotalBase: savedUserCount,
          userSteps: [
            { stepNumber: 1, label: '1. 상품 저장', count: savedUserCount, conversionPct: savedUserCount > 0 ? 100 : null },
            { stepNumber: 2, label: '2. 상품 재조회', count: viewedUsers, conversionPct: pct(viewedUsers, savedUserCount) },
            { stepNumber: 3, label: '3. 원본 쇼핑몰 이동', count: openedUserCount, conversionPct: pct(openedUserCount, savedUserCount) },
            { stepNumber: 4, label: '4. 구매 완료', count: purchasedUsers, conversionPct: pct(purchasedUsers, savedUserCount) },
          ],
        },
        mallPerformance: [
          {
            mallGroup: '무신사',
            savedCards: musinsaSaved,
            revisitEvents: scaleCount(498, periodScale),
            originalOpenEvents: scaleCount(195, periodScale),
            originalOpenCtrPct: musinsaSaved > 0 ? 19.1 : null,
          },
          {
            mallGroup: '지그재그',
            savedCards: zigzagSaved,
            revisitEvents: scaleCount(335, periodScale),
            originalOpenEvents: scaleCount(104, periodScale),
            originalOpenCtrPct: zigzagSaved > 0 ? 15.7 : null,
          },
          {
            mallGroup: '에이블리',
            savedCards: ablySaved,
            revisitEvents: scaleCount(264, periodScale),
            originalOpenEvents: scaleCount(87, periodScale),
            originalOpenCtrPct: ablySaved > 0 ? 15.2 : null,
          },
          {
            mallGroup: '기타(미지원)',
            savedCards: otherSaved,
            revisitEvents: scaleCount(306, periodScale),
            originalOpenEvents: scaleCount(114, periodScale),
            originalOpenCtrPct: otherSaved > 0 ? 17.1 : null,
          },
        ],
        captureSourceShare: {
          clientCount,
          clientSharePct: pct(clientCount, totalSavedInPeriod),
          manualCount,
          manualSharePct: pct(manualCount, totalSavedInPeriod),
          totalCount: totalSavedInPeriod,
        },
        captureSourceWeekly,
        unsupportedDomains: unsupportedRaw.map(([host, cards, users], index) => {
          const scaledCards = scaleCount(cards, periodScale);
          const scaledUsers = Math.min(
            scaledCards,
            scaleCount(users, Math.pow(meta.scale, 0.75) * testFactor),
          );
          return {
            rank: index + 1,
            normalizedHost: host,
            savedCards: scaledCards,
            uniqueSavers: scaledUsers,
          };
        }),
        contextUsage: {
          savedCardCount: totalSavedInPeriod,
          savedUserCount,
          memo: {
            cardCount: memoCards,
            cardRatePct: pct(memoCards, totalSavedInPeriod),
          },
          customTag: {
            userCount: tagUsers,
            userRatePct: pct(tagUsers, savedUserCount),
            cardCount: tagCards,
            cardRatePct: pct(tagCards, totalSavedInPeriod),
          },
          multiBoard: {
            userCount: multiBoardUsers,
            userRatePct: pct(multiBoardUsers, savedUserCount),
            cardCount: multiBoardCards,
            cardRatePct: pct(multiBoardCards, totalSavedInPeriod),
          },
        },
      },
    };
  }
}
