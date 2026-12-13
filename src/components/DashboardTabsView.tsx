'use client';

import dynamic from 'next/dynamic';
import type { DashboardPayload } from '@/lib/analytics/types';
import { useDashboardView } from '@/components/DashboardViewContext';
import { OverviewTab } from '@/components/overview/OverviewTab';

const RetentionTab = dynamic(
  () => import('@/components/retention/RetentionTab').then((mod) => mod.RetentionTab),
  {
    loading: () => <TabLoadingSkeleton />,
  },
);

const HypothesesTab = dynamic(
  () => import('@/components/hypotheses/HypothesesTab').then((mod) => mod.HypothesesTab),
  {
    loading: () => <TabLoadingSkeleton />,
  },
);

function TabLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}

interface DashboardTabsViewProps {
  payload: DashboardPayload;
}

export function DashboardTabsView({ payload }: DashboardTabsViewProps) {
  const { view } = useDashboardView();

  if (view.tab === 'overview') {
    return (
      <OverviewTab
        filters={payload.filters}
        kpi01={payload.kpi01}
        kpi02={payload.kpi02}
        kpi03={payload.kpi03}
        kpi04={payload.kpi04}
        kpi05={payload.kpi05}
      />
    );
  }

  if (view.tab === 'retention') {
    return <RetentionTab kpi03={payload.kpi03} retention={payload.retention} />;
  }

  return <HypothesesTab period={payload.filters.period} hypotheses={payload.hypotheses} />;
}
