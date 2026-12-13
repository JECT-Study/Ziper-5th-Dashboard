'use client';

import type { DashboardInteractiveControls } from '@/components/shell/DashboardShell';
import { RetentionTrendPanel } from '@/components/shared/RetentionTrendPanel';
import { ActionMixPanel } from '@/components/retention/ActionMixPanel';
import { ActionSegmentPanel } from '@/components/retention/ActionSegmentPanel';

interface RetentionTabProps {
  controls: DashboardInteractiveControls;
}

export function RetentionTab({ controls }: RetentionTabProps) {
  const { payload } = controls;

  return (
    <div className="space-y-6">
      {/* Shared KPI-03 Trend Panel (sharedPanelKey: kpi-03.retention-trend) */}
      <RetentionTrendPanel
        summary={payload.kpi03.summary}
        firstSaveWeeks={payload.kpi03.firstSaveWeeks}
      />

      {/* F-03 Action Mix + Action Segment */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ActionMixPanel data={payload.retention.actionMix} />
        <ActionSegmentPanel data={payload.retention.segments} />
      </div>
    </div>
  );
}
