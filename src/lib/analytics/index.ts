import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import type { DashboardFilters } from '@/lib/filters';
import { getServerEnv } from '@/lib/env';
import { withAnalyticsSql } from '@/lib/db';
import { MockDashboardDataProvider } from '@/lib/analytics/mock-provider';
import {
  checkPostgresAnalyticsHealth,
  PostgresDashboardDataProvider,
} from '@/lib/analytics/postgres-provider';
import { formatKstTimestamp } from '@/lib/analytics/kst';
import {
  DashboardPayloadSchema,
  HealthResponseSchema,
  type HealthResponse,
} from '@/lib/analytics/schema';
import { EXPECTED_VIEW_CONTRACTS } from '@/lib/analytics/view-contract';
import type { DashboardPayload } from '@/lib/analytics/types';

/**
 * BFF 캐시 경계: 최대 40개 키(period 5 x revisitDays 4 x excludeTest 2)만 인자로 받는다.
 * UI 전용 상태(tab, selectedKpi, bucket, funnelBasis)는 절대 인자로 전달하지 않는다.
 */
export async function getCachedDashboardPayload(
  period: DashboardFilters['period'],
  revisitDays: DashboardFilters['revisitDays'],
  excludeTest: DashboardFilters['excludeTest'],
): Promise<DashboardPayload> {
  'use cache';
  cacheLife({
    stale: 60,
    revalidate: 180,
    expire: 600,
  });
  cacheTag('dashboard-metrics');

  const env = getServerEnv();
  const payload =
    env.dataSource === 'supabase'
      ? await withAnalyticsSql((sql) =>
          new PostgresDashboardDataProvider(sql, env.excludedUserIds).getDashboardPayload({
            period,
            revisitDays,
            excludeTest,
          }),
        )
      : await new MockDashboardDataProvider().getDashboardPayload({
          period,
          revisitDays,
          excludeTest,
        });

  return DashboardPayloadSchema.parse(payload);
}

/**
 * 읽기 전용 헬스·SQL View 계약 상태 점검 (캐시 우회, 운영 DB 드리프트 즉시 감지용).
 */
export async function getAnalyticsHealth(): Promise<HealthResponse> {
  const env = getServerEnv();
  if (env.dataSource === 'mock') {
    return HealthResponseSchema.parse({
      status: 'ok',
      checkedAtKst: formatKstTimestamp(new Date()),
      dataSource: 'mock',
      database: {
        reachable: true,
        readOnlyEnforced: null,
        statementTimeout: null,
        latencyMs: 0,
      },
      views: {
        expectedCount: EXPECTED_VIEW_CONTRACTS.length as 8,
        verifiedCount: EXPECTED_VIEW_CONTRACTS.length,
        schemaContractValid: true,
        missingViews: [],
        unexpectedViews: [],
        columnMismatches: [],
        piiViolations: [],
      },
    });
  }

  return withAnalyticsSql((sql) => checkPostgresAnalyticsHealth(sql));
}
