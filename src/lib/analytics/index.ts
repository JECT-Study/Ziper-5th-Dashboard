import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import type { DashboardFilters } from '@/lib/filters';
import { MockDashboardDataProvider } from '@/lib/analytics/mock-provider';
import type { DashboardDataProvider, DashboardPayload } from '@/lib/analytics/types';

const provider: DashboardDataProvider = new MockDashboardDataProvider();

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

  return provider.getDashboardPayload({ period, revisitDays, excludeTest });
}
