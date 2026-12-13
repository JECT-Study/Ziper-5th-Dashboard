'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import { RetentionTrendPanel } from '@/components/shared/RetentionTrendPanel';
import { ActionMixPanel } from '@/components/retention/ActionMixPanel';
import { ActionSegmentPanel } from '@/components/retention/ActionSegmentPanel';

interface RetentionTabProps {
  kpi03: DashboardPayload['kpi03'];
  retention: DashboardPayload['retention'];
}

export function RetentionTab({ kpi03, retention }: RetentionTabProps) {
  return (
    <div className="space-y-6">
      <RetentionTrendPanel summary={kpi03.summary} firstSaveWeeks={kpi03.firstSaveWeeks} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ActionMixPanel data={retention.actionMix} />
        <ActionSegmentPanel data={retention.segments} />
      </div>
    </div>
  );
}
