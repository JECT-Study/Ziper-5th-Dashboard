'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import type { DashboardViewState } from '@/lib/filters';
import { DashboardShell } from '@/components/shell/DashboardShell';
import { OverviewTab } from '@/components/overview/OverviewTab';
import { RetentionTab } from '@/components/retention/RetentionTab';
import { HypothesesTab } from '@/components/hypotheses/HypothesesTab';

interface DashboardClientProps {
  payload: DashboardPayload;
  view: DashboardViewState;
}

export function DashboardClient({ payload, view }: DashboardClientProps) {
  return (
    <DashboardShell
      payload={payload}
      view={view}
      renderTabContent={(controls) => {
        if (controls.view.tab === 'overview') {
          return <OverviewTab controls={controls} />;
        }
        if (controls.view.tab === 'retention') {
          return <RetentionTab controls={controls} />;
        }
        return <HypothesesTab controls={controls} />;
      }}
    />
  );
}
