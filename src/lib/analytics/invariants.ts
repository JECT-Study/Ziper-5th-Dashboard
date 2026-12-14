import type { DashboardPayload } from '@/lib/analytics/types';

/**
 * 도메인 불변식(Q1~Q8) 및 PII 유출 차단 검증기.
 * - 단위 테스트, PG17 DB 통합 테스트, PR Live API 계약 검증 스크립트에서 공유한다.
 */

const FORBIDDEN_PAYLOAD_KEYS = new Set([
  'email',
  'passwordhash',
  'password_hash',
  'nickname',
  'providerid',
  'provider_id',
  'tokenhash',
  'token_hash',
  'previoustokenhash',
  'previous_token_hash',
  'codehash',
  'code_hash',
  'producturl',
  'product_url',
  'producttitle',
  'product_title',
  'sharedurl',
  'shared_url',
  'imageurl',
  'image_url',
  'rawmemo',
  'memotext',
  'useragent',
  'user_agent',
]);

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const FULL_URL_PATTERN = /https?:\/\//i;
const SECRET_PATTERN = /(postgres(ql)?:\/\/|Bearer\s+[A-Za-z0-9._-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.)/i;

export function scanPiiLeaks(value: unknown, path = '$'): string[] {
  const leaks: string[] = [];

  if (typeof value === 'string') {
    if (EMAIL_PATTERN.test(value)) {
      leaks.push(`${path}: string value resembles an email address`);
    }
    if (FULL_URL_PATTERN.test(value)) {
      leaks.push(`${path}: string value exposes raw HTTP(S) URL`);
    }
    if (SECRET_PATTERN.test(value)) {
      leaks.push(`${path}: string value resembles a secret, JWT, or DB connection string`);
    }
    return leaks;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      leaks.push(...scanPiiLeaks(item, `${path}[${index}]`));
    });
    return leaks;
  }

  if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      const normalized = key.toLowerCase();
      if (FORBIDDEN_PAYLOAD_KEYS.has(normalized)) {
        leaks.push(`${path}.${key}: forbidden PII/raw-content property name`);
      }
      leaks.push(...scanPiiLeaks(nested, `${path}.${key}`));
    }
  }

  return leaks;
}

function isStrictlyAscending(values: readonly string[]): boolean {
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] <= values[i - 1]) {
      return false;
    }
  }
  return true;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function expectedPct(num: number, den: number): number | null {
  if (den <= 0) return null;
  return round1((num / den) * 100);
}

function approxEq(a: number | null, b: number | null, tolerance = 0.15): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= tolerance;
}

export function collectDashboardInvariantViolations(payload: DashboardPayload): string[] {
  const violations: string[] = [];
  const check = (condition: boolean, message: string) => {
    if (!condition) violations.push(message);
  };

  // 0. PII & secret scan
  violations.push(...scanPiiLeaks(payload));

  // 1. Filters & Freshness
  const expectedDays: Record<DashboardPayload['filters']['period'], number | null> = {
    '7d': 7,
    '14d': 14,
    '30d': 30,
    '90d': 90,
    all: null,
  };
  const fixedDays = expectedDays[payload.filters.period];
  if (fixedDays !== null) {
    check(
      payload.freshness.periodDays === fixedDays,
      `freshness.periodDays (${payload.freshness.periodDays}) must equal ${fixedDays} for period=${payload.filters.period}`,
    );
  }
  check(
    payload.kpi04.rate.revisitDays === payload.filters.revisitDays,
    `kpi04.rate.revisitDays (${payload.kpi04.rate.revisitDays}) must equal filters.revisitDays (${payload.filters.revisitDays})`,
  );

  // 2. KPI-01 (Q4, Q6)
  const { snapshot, newPeriod, dailySeries, weeklySeries, channels } = payload.kpi01;
  check(
    snapshot.activeCount + snapshot.withdrawnCount === snapshot.totalCount,
    `kpi01.snapshot: active (${snapshot.activeCount}) + withdrawn (${snapshot.withdrawnCount}) !== total (${snapshot.totalCount})`,
  );
  check(
    approxEq(snapshot.withdrawnSharePct, expectedPct(snapshot.withdrawnCount, snapshot.totalCount)),
    `kpi01.snapshot.withdrawnSharePct mismatch`,
  );
  const channelProviders = new Set(channels.map((c) => c.provider));
  check(
    channelProviders.size === 4,
    `kpi01.channels must contain 4 distinct auth providers`,
  );
  const channelSum = channels.reduce((s, c) => s + c.count, 0);
  check(
    channelSum === snapshot.totalCount,
    `kpi01.channels sum (${channelSum}) !== snapshot.totalCount (${snapshot.totalCount})`,
  );
  if (payload.filters.period === 'all') {
    check(
      newPeriod.previousCount === null &&
        newPeriod.deltaPct === null &&
        newPeriod.comparisonLabel.includes('비교 기간 없음'),
      `Q6 violation: period=all must have previousCount=null, deltaPct=null, and comparisonLabel containing '비교 기간 없음'`,
    );
  }
  check(
    isStrictlyAscending(dailySeries.map((p) => p.bucketKey)),
    `kpi01.dailySeries must be strictly ascending by bucketKey`,
  );
  check(
    isStrictlyAscending(weeklySeries.map((p) => p.bucketKey)),
    `kpi01.weeklySeries must be strictly ascending by bucketKey`,
  );
  for (const [seriesName, series] of [
    ['dailySeries', dailySeries],
    ['weeklySeries', weeklySeries],
  ] as const) {
    for (let i = 0; i < series.length; i += 1) {
      check(
        series[i].activeCumulativeProxy <= snapshot.activeCount,
        `kpi01.${seriesName}[${i}].activeCumulativeProxy (${series[i].activeCumulativeProxy}) > snapshot.activeCount (${snapshot.activeCount})`,
      );
      if (i > 0) {
        check(
          series[i].activeCumulativeProxy >= series[i - 1].activeCumulativeProxy,
          `kpi01.${seriesName}[${i}].activeCumulativeProxy must be monotonically non-decreasing`,
        );
      }
    }
  }

  // 3. KPI-02 (Q6, Q8, ASC series)
  const { latestCompletedWeek, periodAverage, activeUserAverage, weeklyRows: saveRows } =
    payload.kpi02;
  check(
    latestCompletedWeek.isCompleteWeek === true,
    `kpi02.latestCompletedWeek.isCompleteWeek must be true`,
  );
  check(
    isStrictlyAscending(saveRows.map((r) => r.weekStart)),
    `kpi02.weeklyRows must be strictly ascending by weekStart`,
  );
  check(
    saveRows.filter((r) => r.badge === 'this-week').length <= 1,
    `kpi02.weeklyRows must have at most one 'this-week' badge`,
  );
  check(
    saveRows.filter((r) => r.badge === 'last-week').length <= 1,
    `kpi02.weeklyRows must have at most one 'last-week' badge`,
  );
  for (const row of saveRows) {
    if (row.activeSavers === 0) {
      check(row.avgPerSaver === null, `kpi02.weeklyRows[${row.weekStart}]: avgPerSaver must be null when activeSavers=0`);
    } else {
      check(
        row.totalSavedCards >= row.activeSavers && row.avgPerSaver !== null,
        `kpi02.weeklyRows[${row.weekStart}]: totalSavedCards (${row.totalSavedCards}) must be >= activeSavers (${row.activeSavers})`,
      );
    }
  }
  if (activeUserAverage.activeUserBase === 0) {
    check(activeUserAverage.avgPerActiveUser === null, `kpi02.activeUserAverage.avgPerActiveUser must be null when activeUserBase=0`);
  }
  if (fixedDays !== null) {
    const expectedWeeklyAvg = Math.round((periodAverage.totalSavedCards * 7) / fixedDays);
    check(
      periodAverage.weeklyEquivalentAverage === expectedWeeklyAvg,
      `Q6 violation: kpi02.periodAverage.weeklyEquivalentAverage (${periodAverage.weeklyEquivalentAverage}) must equal Math.round(${periodAverage.totalSavedCards} * 7 / ${fixedDays}) = ${expectedWeeklyAvg}`,
    );
  }
  if (payload.freshness.dataSource === 'supabase') {
    const weeklySum = saveRows.reduce((s, r) => s + r.totalSavedCards, 0);
    check(
      weeklySum === periodAverage.totalSavedCards,
      `kpi02: sum(weeklyRows.totalSavedCards)=${weeklySum} !== periodAverage.totalSavedCards=${periodAverage.totalSavedCards}`,
    );
  }

  // 4. KPI-03 (Q1, Q8)
  const { summary: retSummary, firstSaveWeeks } = payload.kpi03;
  check(
    retSummary.returnedUserCount <= retSummary.matureUserCount,
    `kpi03.summary: returnedUserCount (${retSummary.returnedUserCount}) > matureUserCount (${retSummary.matureUserCount})`,
  );
  if (retSummary.matureUserCount === 0) {
    check(
      retSummary.returnRatePct === null && retSummary.emptyReason !== null,
      `Q8 violation: kpi03 must set returnRatePct=null and non-null emptyReason when matureUserCount=0`,
    );
  } else {
    check(
      approxEq(retSummary.returnRatePct, expectedPct(retSummary.returnedUserCount, retSummary.matureUserCount)),
      `kpi03.summary.returnRatePct mismatch`,
    );
  }
  if (payload.filters.period === '7d') {
    check(
      retSummary.matureUserCount === 0 && retSummary.returnRatePct === null,
      `Q1 violation: period=7d must have 0 mature users for 7d+ retention`,
    );
  }
  check(
    isStrictlyAscending(firstSaveWeeks.map((r) => r.weekStart)),
    `kpi03.firstSaveWeeks must be strictly ascending by weekStart`,
  );
  for (const w of firstSaveWeeks) {
    check(
      w.returnedUserCount <= w.matureUserCount,
      `kpi03.firstSaveWeeks[${w.weekStart}]: returnedUserCount > matureUserCount`,
    );
    if (!w.isMatured) {
      check(
        w.matureUserCount === 0 && w.returnedUserCount === 0 && w.returnRatePct === null,
        `kpi03.firstSaveWeeks[${w.weekStart}]: unmatured week must have zero counts and null rate`,
      );
    }
  }

  // 5. KPI-04 (Q1, Q8)
  const { rate: revisitRate, totalEvents: revisitTotalEvents, weeklyEvents } = payload.kpi04;
  check(
    revisitRate.revisitedCardCount <= revisitRate.matureCardCount,
    `kpi04.rate: revisitedCardCount > matureCardCount`,
  );
  check(
    revisitRate.revisitedUserCount <= revisitRate.matureUserCount,
    `kpi04.rate: revisitedUserCount > matureUserCount`,
  );
  if (revisitRate.matureCardCount === 0) {
    check(
      revisitRate.cardRatePct === null && revisitRate.emptyReason !== null,
      `Q8 violation: kpi04 must set cardRatePct=null and emptyReason when matureCardCount=0`,
    );
  } else {
    check(
      approxEq(revisitRate.cardRatePct, expectedPct(revisitRate.revisitedCardCount, revisitRate.matureCardCount)),
      `kpi04.rate.cardRatePct mismatch`,
    );
  }
  if (
    (payload.filters.period === '7d' && payload.filters.revisitDays >= 7) ||
    (payload.filters.period === '14d' && payload.filters.revisitDays >= 14)
  ) {
    check(
      revisitRate.matureCardCount === 0 && revisitRate.cardRatePct === null,
      `Q1 violation: period=${payload.filters.period} with revisitDays=${payload.filters.revisitDays} must have 0 mature cards`,
    );
  }
  check(
    isStrictlyAscending(weeklyEvents.map((e) => e.weekStart)),
    `kpi04.weeklyEvents must be strictly ascending by weekStart`,
  );
  const revisitEventsSum = weeklyEvents.reduce((s, e) => s + e.eventCount, 0);
  check(
    revisitEventsSum === revisitTotalEvents,
    `kpi04: sum(weeklyEvents.eventCount)=${revisitEventsSum} !== totalEvents=${revisitTotalEvents}`,
  );

  // 6. KPI-05 (Q1, Q8, ASC series)
  const { rate: openRate, firstLatency, weeklyRows: openRows } = payload.kpi05;
  check(
    openRate.openedCardCount <= openRate.savedCardCount,
    `kpi05.rate: openedCardCount (${openRate.openedCardCount}) > savedCardCount (${openRate.savedCardCount})`,
  );
  check(
    openRate.openedUserCount <= openRate.savedUserCount,
    `kpi05.rate: openedUserCount (${openRate.openedUserCount}) > savedUserCount (${openRate.savedUserCount})`,
  );
  check(
    approxEq(openRate.cardCtrPct, expectedPct(openRate.openedCardCount, openRate.savedCardCount)),
    `kpi05.rate.cardCtrPct mismatch`,
  );
  check(
    approxEq(openRate.userConversionPct, expectedPct(openRate.openedUserCount, openRate.savedUserCount)),
    `kpi05.rate.userConversionPct mismatch`,
  );
  if (openRate.openedCardCount === 0) {
    check(
      firstLatency.medianMinutes === null && firstLatency.formattedLabel === null,
      `kpi05.firstLatency must be null when openedCardCount=0`,
    );
  }
  check(
    isStrictlyAscending(openRows.map((r) => r.weekStart)),
    `kpi05.weeklyRows must be strictly ascending by weekStart`,
  );
  check(
    openRows.filter((r) => r.badge === 'this-week').length <= 1,
    `kpi05.weeklyRows must have at most one 'this-week' badge`,
  );
  check(
    openRows.filter((r) => r.badge === 'last-week').length <= 1,
    `kpi05.weeklyRows must have at most one 'last-week' badge`,
  );

  // 7. F-03 Retention (Q1, Q5, Q8)
  const { actionMix, segments } = payload.retention;
  const actionCats = new Set(actionMix.categories.map((c) => c.category));
  check(actionCats.size === 4, `retention.actionMix must contain 4 distinct categories`);
  const periodActionSum = actionMix.categories.reduce((s, c) => s + c.periodCount, 0);
  const after7dActionSum = actionMix.categories.reduce((s, c) => s + c.after7dCount, 0);
  check(
    periodActionSum === actionMix.periodTotalEvents,
    `retention.actionMix: sum(periodCount)=${periodActionSum} !== periodTotalEvents=${actionMix.periodTotalEvents}`,
  );
  check(
    after7dActionSum === actionMix.after7dTotalEvents,
    `retention.actionMix: sum(after7dCount)=${after7dActionSum} !== after7dTotalEvents=${actionMix.after7dTotalEvents}`,
  );
  for (const cat of actionMix.categories) {
    check(
      cat.after7dCount <= cat.periodCount,
      `Q5 violation: retention.actionMix[${cat.category}].after7dCount (${cat.after7dCount}) > periodCount (${cat.periodCount})`,
    );
  }

  const segKeys = new Set(segments.segments.map((s) => s.segment));
  check(segKeys.size === 4, `retention.segments must contain 4 distinct segments`);
  const segUserSum = segments.segments.reduce((s, row) => s + row.userCount, 0);
  check(
    segUserSum === segments.matureUserCount,
    `retention.segments: sum(userCount)=${segUserSum} !== matureUserCount=${segments.matureUserCount}`,
  );
  check(
    segments.matureUserCount === retSummary.matureUserCount,
    `cross-panel invariant: retention.segments.matureUserCount (${segments.matureUserCount}) !== kpi03.summary.matureUserCount (${retSummary.matureUserCount})`,
  );
  const oneOff = segments.segments.find((s) => s.segment === 'ONE_OFF');
  if (oneOff) {
    const expectedOneOff = retSummary.matureUserCount - retSummary.returnedUserCount;
    check(
      oneOff.userCount === expectedOneOff,
      `cross-panel invariant: ONE_OFF (${oneOff.userCount}) !== mature - returned (${expectedOneOff})`,
    );
  }

  // 8. HYP-01 Multi-Mall
  const { multiMallSummary: mm, multiMallDistribution: mmDist } = payload.hypotheses;
  check(
    mm.threePlusUserCount <= mm.twoPlusUserCount && mm.twoPlusUserCount <= mm.eligibleUserCount,
    `hypotheses.multiMallSummary ordering violated (3+ <= 2+ <= eligible)`,
  );
  const mmDistSum = mmDist.reduce((s, r) => s + r.userCount, 0);
  check(
    mmDistSum === mm.eligibleUserCount,
    `hypotheses.multiMallDistribution sum (${mmDistSum}) !== eligibleUserCount (${mm.eligibleUserCount})`,
  );
  const distByBucket = new Map(mmDist.map((r) => [r.bucketLabel, r.userCount]));
  const twoPlusFromDist =
    (distByBucket.get('2곳') ?? 0) +
    (distByBucket.get('3곳') ?? 0) +
    (distByBucket.get('4곳+') ?? 0);
  const threePlusFromDist = (distByBucket.get('3곳') ?? 0) + (distByBucket.get('4곳+') ?? 0);
  check(
    twoPlusFromDist === mm.twoPlusUserCount,
    `hypotheses.multiMallSummary.twoPlusUserCount mismatch vs distribution`,
  );
  check(
    threePlusFromDist === mm.threePlusUserCount,
    `hypotheses.multiMallSummary.threePlusUserCount mismatch vs distribution`,
  );
  if (mm.eligibleUserCount === 0) {
    check(
      mm.twoPlusRatePct === null && mm.threePlusRatePct === null && mm.avgMallCount === null,
      `Q8 violation: multiMallSummary rates/avg must be null when eligibleUserCount=0`,
    );
  }

  // 9. HYP-02 Mall Performance, Capture Source, Unsupported Domains
  const { mallPerformance, captureSourceShare, captureSourceWeekly, unsupportedDomains } =
    payload.hypotheses;
  check(
    new Set(mallPerformance.map((m) => m.mallGroup)).size === 4,
    `hypotheses.mallPerformance must contain 4 distinct mall groups`,
  );
  check(
    captureSourceShare.clientCount + captureSourceShare.manualCount ===
      captureSourceShare.totalCount,
    `hypotheses.captureSourceShare: client + manual !== total`,
  );
  check(
    isStrictlyAscending(captureSourceWeekly.map((p) => p.weekStart)),
    `hypotheses.captureSourceWeekly must be strictly ascending by weekStart`,
  );
  if (payload.freshness.dataSource === 'supabase') {
    const mallSavedSum = mallPerformance.reduce((s, m) => s + m.savedCards, 0);
    check(
      mallSavedSum === openRate.savedCardCount,
      `hypotheses.mallPerformance savedCards sum (${mallSavedSum}) !== savedCardCount (${openRate.savedCardCount})`,
    );
    const captureWeeklySum = captureSourceWeekly.reduce(
      (s, w) => s + w.clientCount + w.manualCount,
      0,
    );
    check(
      captureWeeklySum === captureSourceShare.totalCount,
      `hypotheses.captureSourceWeekly sum (${captureWeeklySum}) !== captureSourceShare.totalCount (${captureSourceShare.totalCount})`,
    );
  }
  for (let i = 0; i < unsupportedDomains.length; i += 1) {
    const row = unsupportedDomains[i];
    check(row.rank === i + 1, `hypotheses.unsupportedDomains[${i}].rank must be ${i + 1}`);
    check(
      row.uniqueSavers <= row.savedCards,
      `hypotheses.unsupportedDomains[${row.normalizedHost}]: uniqueSavers (${row.uniqueSavers}) > savedCards (${row.savedCards})`,
    );
    check(
      !row.normalizedHost.startsWith('www.') && !row.normalizedHost.startsWith('m.'),
      `hypotheses.unsupportedDomains[${row.normalizedHost}]: must strip www./m. prefix`,
    );
    if (i > 0) {
      check(
        row.savedCards <= unsupportedDomains[i - 1].savedCards,
        `hypotheses.unsupportedDomains must be sorted descending by savedCards`,
      );
    }
  }

  // 10. HYP-03 Funnel
  const { funnel } = payload.hypotheses;
  check(
    funnel.cardTotalBase === openRate.savedCardCount,
    `hypotheses.funnel.cardTotalBase (${funnel.cardTotalBase}) !== kpi05.rate.savedCardCount (${openRate.savedCardCount})`,
  );
  check(
    funnel.userTotalBase === openRate.savedUserCount,
    `hypotheses.funnel.userTotalBase (${funnel.userTotalBase}) !== kpi05.rate.savedUserCount (${openRate.savedUserCount})`,
  );
  for (const [basis, base, steps] of [
    ['card', funnel.cardTotalBase, funnel.cardSteps],
    ['user', funnel.userTotalBase, funnel.userSteps],
  ] as const) {
    check(steps[0].stepNumber === 1 && steps[0].count === base, `funnel.${basis} step 1 must equal totalBase`);
    for (let i = 0; i < steps.length; i += 1) {
      check(steps[i].stepNumber === i + 1, `funnel.${basis}[${i}].stepNumber must be ${i + 1}`);
      check(
        steps[i].count <= base,
        `funnel.${basis} step ${i + 1} count (${steps[i].count}) > base (${base})`,
      );
      check(
        approxEq(steps[i].conversionPct, expectedPct(steps[i].count, base)),
        `funnel.${basis} step ${i + 1} conversionPct mismatch`,
      );
    }
  }

  // 11. HYP-04 Context Usage (Q2, Q7, Q8)
  const { contextUsage: ctx } = payload.hypotheses;
  check(
    ctx.savedCardCount === openRate.savedCardCount,
    `hypotheses.contextUsage.savedCardCount (${ctx.savedCardCount}) !== kpi05.rate.savedCardCount (${openRate.savedCardCount})`,
  );
  check(
    ctx.savedUserCount === openRate.savedUserCount,
    `hypotheses.contextUsage.savedUserCount (${ctx.savedUserCount}) !== kpi05.rate.savedUserCount (${openRate.savedUserCount})`,
  );
  check(ctx.memo.cardCount <= ctx.savedCardCount, `contextUsage.memo.cardCount > savedCardCount`);
  check(ctx.customTag.cardCount <= ctx.savedCardCount, `contextUsage.customTag.cardCount > savedCardCount`);
  check(ctx.customTag.userCount <= ctx.savedUserCount, `contextUsage.customTag.userCount > savedUserCount`);
  check(ctx.multiBoard.cardCount <= ctx.savedCardCount, `contextUsage.multiBoard.cardCount > savedCardCount`);
  check(ctx.multiBoard.userCount <= ctx.savedUserCount, `contextUsage.multiBoard.userCount > savedUserCount`);

  return violations;
}
