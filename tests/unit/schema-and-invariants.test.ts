import { describe, expect, it } from 'vitest';
import { PERIOD_PRESETS, REVISIT_DAYS_PRESETS } from '@/lib/filter-params';
import { MockDashboardDataProvider } from '@/lib/analytics/mock-provider';
import { DashboardPayloadSchema } from '@/lib/analytics/schema';
import {
  collectDashboardInvariantViolations,
  scanPiiLeaks,
} from '@/lib/analytics/invariants';
import {
  diffViewContract,
  EXPECTED_VIEW_CONTRACTS,
  isStatementTimeoutWithinContract,
  parsePgStatementTimeoutMs,
  type ActualViewColumnRow,
} from '@/lib/analytics/view-contract';

function buildValidViewRows(): ActualViewColumnRow[] {
  const rows: ActualViewColumnRow[] = [];
  for (const view of EXPECTED_VIEW_CONTRACTS) {
    view.columns.forEach((col, index) => {
      rows.push({
        table_name: view.viewName,
        column_name: col.name,
        ordinal_position: index + 1,
        udt_name: col.udtName,
      });
    });
  }
  return rows;
}

describe('DashboardPayloadSchema & Q1~Q8 invariants (all 40 cache keys)', () => {
  const mockProvider = new MockDashboardDataProvider();

  it('passes strict Zod schema and all domain invariants for every 40 filter combination', async () => {
    for (const period of PERIOD_PRESETS) {
      for (const revisitDays of REVISIT_DAYS_PRESETS) {
        for (const excludeTest of [true, false]) {
          const payload = await mockProvider.getDashboardPayload({
            period,
            revisitDays,
            excludeTest,
          });
          const parsed = DashboardPayloadSchema.safeParse(payload);
          expect(
            parsed.success,
            `Schema failed for ${period}/${revisitDays}/${excludeTest}: ${!parsed.success ? parsed.error.message : ''}`,
          ).toBe(true);

          const violations = collectDashboardInvariantViolations(payload);
          expect(
            violations,
            `Invariant violations for ${period}/${revisitDays}/${excludeTest}`,
          ).toEqual([]);
        }
      }
    }
  });

  it('rejects extra unexpected fields in DashboardPayloadSchema (strictObject)', async () => {
    const base = await mockProvider.getDashboardPayload({
      period: '30d',
      revisitDays: 7,
      excludeTest: true,
    });
    const withTopExtra = { ...base, unexpectedKey: true };
    expect(DashboardPayloadSchema.safeParse(withTopExtra).success).toBe(false);

    const withNestedExtra = {
      ...base,
      kpi01: {
        ...base.kpi01,
        snapshot: {
          ...base.kpi01.snapshot,
          email: 'leak@ziper.cc',
        },
      },
    };
    expect(DashboardPayloadSchema.safeParse(withNestedExtra).success).toBe(false);
  });

  it('rejects out-of-range percentages and unnormalized hostnames', async () => {
    const base = await mockProvider.getDashboardPayload({
      period: '30d',
      revisitDays: 7,
      excludeTest: true,
    });
    const over100 = {
      ...base,
      kpi03: {
        ...base.kpi03,
        summary: { ...base.kpi03.summary, returnRatePct: 100.5 },
      },
    };
    expect(DashboardPayloadSchema.safeParse(over100).success).toBe(false);
    const negative = structuredClone(base);
    negative.kpi01.snapshot.activeCount = -1;
    expect(DashboardPayloadSchema.safeParse(negative).success).toBe(false);

    const badHost = {
      ...base,
      hypotheses: {
        ...base.hypotheses,
        unsupportedDomains: [
          {
            rank: 1,
            normalizedHost: 'https://www.29cm.co.kr/item/1',
            savedCards: 10,
            uniqueSavers: 5,
          },
        ],
      },
    };
    expect(DashboardPayloadSchema.safeParse(badHost).success).toBe(false);
  });

  it('detects PII keys, emails, raw URLs, and connection strings via scanPiiLeaks', () => {
    expect(scanPiiLeaks({ email: 'a@b.com' }).length).toBeGreaterThanOrEqual(2);
    expect(scanPiiLeaks({ label: 'contact admin@ziper.cc now' }).length).toBe(1);
    expect(scanPiiLeaks({ label: 'https://musinsa.com/app/goods/123' }).length).toBe(1);
    expect(scanPiiLeaks({ label: 'postgresql://user:pass@host:5432/postgres' }).length).toBe(1);
    expect(scanPiiLeaks({ safeHost: '29cm.co.kr', count: 42 })).toEqual([]);
    expect(scanPiiLeaks({ rows: [{ nickname: 'fixture' }] })).toEqual([
      expect.stringContaining('$.rows[0].nickname'),
    ]);
  });

  it('detects Q5, Q6 and duplicate weekly buckets even when values are in range', async () => {
    const base = await mockProvider.getDashboardPayload({
      period: 'all', revisitDays: 7, excludeTest: true,
    });
    const mix = base.retention.actionMix;
    mix.categories[0].after7dCount = mix.categories[0].periodCount + 1;
    mix.after7dTotalEvents = mix.categories.reduce((sum, row) => sum + row.after7dCount, 0);
    base.kpi01.newPeriod.previousCount = 0;
    base.kpi02.weeklyRows[1].weekStart = base.kpi02.weeklyRows[0].weekStart;
    expect(collectDashboardInvariantViolations(base)).toEqual(expect.arrayContaining([
      expect.stringContaining('Q5 violation'),
      expect.stringContaining('Q6 violation'),
      expect.stringContaining('kpi02.weeklyRows must be strictly ascending'),
    ]));
  });

  it('detects Q1, Q8 and ordering invariant violations', async () => {
    const base = await mockProvider.getDashboardPayload({
      period: '7d',
      revisitDays: 7,
      excludeTest: true,
    });

    // Q1 violation: period=7d should never report non-zero 7d+ mature users
    const brokenQ1 = {
      ...base,
      kpi03: {
        ...base.kpi03,
        summary: {
          matureUserCount: 10,
          returnedUserCount: 4,
          returnRatePct: 40,
          emptyReason: null,
        },
      },
    };
    expect(
      collectDashboardInvariantViolations(brokenQ1).some((v) => v.includes('Q1 violation')),
    ).toBe(true);

    base.kpi04.rate.cardRatePct = 0;
    expect(collectDashboardInvariantViolations(base)).toContainEqual(
      expect.stringContaining('Q8 violation: kpi04'),
    );

    // Non-ascending weeklyRows
    const base30 = await mockProvider.getDashboardPayload({
      period: '30d',
      revisitDays: 7,
      excludeTest: true,
    });
    const reversedKpi02 = {
      ...base30,
      kpi02: {
        ...base30.kpi02,
        weeklyRows: [...base30.kpi02.weeklyRows].reverse(),
      },
    };
    expect(
      collectDashboardInvariantViolations(reversedKpi02).some((v) =>
        v.includes('kpi02.weeklyRows must be strictly ascending'),
      ),
    ).toBe(true);

    // Q6 double-rounding regression check: 2480 * 7 / 30 = 578.67 -> 579 (not 578)
    expect(base30.kpi02.periodAverage.weeklyEquivalentAverage).toBe(579);
    expect(base30.kpi02.latestCompletedWeek.weekStart).toBe('2026-11-30');
    expect(base30.kpi02.latestCompletedWeek.rangeLabel).toBe('11.30–12.06');

    const doubleRounded = {
      ...base30,
      kpi02: {
        ...base30.kpi02,
        periodAverage: { ...base30.kpi02.periodAverage, weeklyEquivalentAverage: 578 },
      },
    };
    expect(
      collectDashboardInvariantViolations(doubleRounded).some((v) =>
        v.includes('Q6 violation: kpi02.periodAverage.weeklyEquivalentAverage'),
      ),
    ).toBe(true);
  });

  it('parses and enforces PostgreSQL statement_timeout within 5s contract', () => {
    expect(parsePgStatementTimeoutMs('5s')).toBe(5000);
    expect(parsePgStatementTimeoutMs('5000ms')).toBe(5000);
    expect(parsePgStatementTimeoutMs('0')).toBe(0);
    expect(parsePgStatementTimeoutMs('1min')).toBe(60000);
    expect(parsePgStatementTimeoutMs('invalid')).toBeNull();

    expect(isStatementTimeoutWithinContract('5s')).toBe(true);
    expect(isStatementTimeoutWithinContract('3000ms')).toBe(true);
    expect(isStatementTimeoutWithinContract('0')).toBe(false);
    expect(isStatementTimeoutWithinContract('6s')).toBe(false);
    expect(isStatementTimeoutWithinContract('30s')).toBe(false);
    expect(isStatementTimeoutWithinContract(null)).toBe(false);
  });
});

describe('diffViewContract (SQL View schema contract enforcement)', () => {
  it('rejects missing views and swapped column positions independently of row order', () => {
    const rows = buildValidViewRows().reverse();
    expect(diffViewContract(rows).valid).toBe(true);
    const missing = diffViewContract(rows.filter((row) => row.table_name !== 'v_tags'));
    expect(missing.valid).toBe(false);
    expect(missing.missingViews).toEqual(['v_tags']);
    expect(missing.verifiedViewCount).toBe(7);

    const [a, b] = rows.filter((row) => row.table_name === 'v_users');
    [a.ordinal_position, b.ordinal_position] = [b.ordinal_position, a.ordinal_position];
    const swapped = diffViewContract(rows);
    expect(swapped.valid).toBe(false);
    expect(swapped.columnMismatches).toHaveLength(2);
  });

  it('passes when all 8 views match exact column names, order, and PostgreSQL udt_name', () => {
    const diff = diffViewContract(buildValidViewRows());
    expect(diff.valid).toBe(true);
    expect(diff.verifiedViewCount).toBe(8);
    expect(diff.missingViews).toEqual([]);
    expect(diff.unexpectedViews).toEqual([]);
    expect(diff.columnMismatches).toEqual([]);
    expect(diff.piiViolations).toEqual([]);
  });

  it('fails immediately when a column is dropped, renamed, retyped, reordered, or leaks PII', () => {
    // Missing column
    const missingCol = buildValidViewRows().filter(
      (r) => !(r.table_name === 'v_product_cards' && r.column_name === 'has_memo'),
    );
    const diffMissing = diffViewContract(missingCol);
    expect(diffMissing.valid).toBe(false);
    expect(diffMissing.columnMismatches.some((m) => m.includes('missing column "has_memo"'))).toBe(
      true,
    );

    // Type drift
    const wrongType = buildValidViewRows().map((r) =>
      r.table_name === 'v_users' && r.column_name === 'user_id' ? { ...r, udt_name: 'int4' } : r,
    );
    const diffType = diffViewContract(wrongType);
    expect(diffType.valid).toBe(false);
    expect(
      diffType.columnMismatches.some((m) => m.includes('expected udt_name="int8", got "int4"')),
    ).toBe(true);

    // PII leak column added
    const leakedPii: ActualViewColumnRow[] = [
      ...buildValidViewRows(),
      { table_name: 'v_users', column_name: 'email', ordinal_position: 5, udt_name: 'varchar' },
    ];
    const diffPii = diffViewContract(leakedPii);
    expect(diffPii.valid).toBe(false);
    expect(diffPii.piiViolations).toEqual(['v_users.email']);

    // Unexpected extra view
    const extraView: ActualViewColumnRow[] = [
      ...buildValidViewRows(),
      { table_name: 'v_debug', column_name: 'id', ordinal_position: 1, udt_name: 'int8' },
    ];
    const diffExtra = diffViewContract(extraView);
    expect(diffExtra.valid).toBe(false);
    expect(diffExtra.unexpectedViews).toEqual(['v_debug']);
  });
});
