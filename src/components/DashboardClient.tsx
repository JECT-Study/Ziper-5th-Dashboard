'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import type { DashboardViewState } from '@/lib/filters';
import { DashboardShell } from '@/components/shell/DashboardShell';
import { OverviewTab } from '@/components/overview/OverviewTab';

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
        return (
          <section className="rounded-2xl border border-border bg-tile p-8 text-center text-sm text-muted-foreground">
            {controls.view.tab === 'retention' ? '지속 활용' : '가설 검증'} 탭 콘텐츠가 다음
            슬라이스에서 연결됩니다.
          </section>
        );
      }}
    />
  );
}
