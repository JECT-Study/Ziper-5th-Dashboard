import { Suspense } from 'react';
import { parseDashboardQuery } from '@/lib/filter-params';
import { getCachedDashboardPayload } from '@/lib/analytics';
import { AppHeader } from '@/components/shell/AppHeader';
import { DashboardViewProvider } from '@/components/DashboardViewContext';
import { DashboardShell } from '@/components/shell/DashboardShell';
import { DashboardTabsView } from '@/components/DashboardTabsView';

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function FreshnessBadgeSlot({ searchParams }: HomePageProps) {
  const rawParams = await searchParams;
  const { filters } = parseDashboardQuery(rawParams);
  const payload = await getCachedDashboardPayload(
    filters.period,
    filters.revisitDays,
    filters.excludeTest,
  );

  return (
    <div className="flex items-center gap-2">
      {payload.freshness.dataSource === 'mock' ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          Mock 프리뷰
        </span>
      ) : null}
      <span className="tabular-nums inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
        {payload.freshness.generatedAtKst} 갱신
      </span>
    </div>
  );
}

async function DashboardWorkspace({ searchParams }: HomePageProps) {
  const rawParams = await searchParams;
  const { filters, view } = parseDashboardQuery(rawParams);
  const payload = await getCachedDashboardPayload(
    filters.period,
    filters.revisitDays,
    filters.excludeTest,
  );

  return (
    <DashboardViewProvider filters={filters} initialView={view}>
      <DashboardShell freshness={payload.freshness}>
        <DashboardTabsView payload={payload} />
      </DashboardShell>
    </DashboardViewProvider>
  );
}

function WorkspaceFallback() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-6 lg:px-8">
      <div className="h-12 w-full animate-pulse rounded-xl bg-muted" />
      <div className="h-12 w-full animate-pulse rounded-xl bg-info/60" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-80 w-full animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}

export default function DashboardPage({ searchParams }: HomePageProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader
        freshnessSlot={
          <Suspense
            fallback={
              <span className="inline-flex h-6 w-32 animate-pulse rounded-full bg-muted" />
            }
          >
            <FreshnessBadgeSlot searchParams={searchParams} />
          </Suspense>
        }
      />

      <Suspense fallback={<WorkspaceFallback />}>
        <DashboardWorkspace searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
