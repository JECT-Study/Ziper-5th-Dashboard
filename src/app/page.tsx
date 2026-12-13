import { Suspense } from 'react';
import { parseDashboardQuery } from '@/lib/filters';
import { getCachedDashboardPayload } from '@/lib/analytics';
import { DashboardShell } from '@/components/shell/DashboardShell';

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function DashboardEntry({ searchParams }: HomePageProps) {
  const rawParams = await searchParams;
  const { filters, view } = parseDashboardQuery(rawParams);
  const payload = await getCachedDashboardPayload(
    filters.period,
    filters.revisitDays,
    filters.excludeTest,
  );

  return <DashboardShell payload={payload} view={view} />;
}

function DashboardFallback() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-8 lg:px-8">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="h-12 w-full animate-pulse rounded-xl bg-muted" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-36 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage({ searchParams }: HomePageProps) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardEntry searchParams={searchParams} />
    </Suspense>
  );
}
