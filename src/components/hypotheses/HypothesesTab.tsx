'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import type { PeriodPreset } from '@/lib/filter-params';
import { useDashboardView } from '@/components/DashboardViewContext';
import { MultiMallPanel } from '@/components/hypotheses/MultiMallPanel';
import { WishlistFunnelPanel } from '@/components/hypotheses/WishlistFunnelPanel';
import { MallAndCapturePanel } from '@/components/hypotheses/MallAndCapturePanel';
import { ContextUsagePanel } from '@/components/hypotheses/ContextUsagePanel';
import { UnsupportedDomainsPanel } from '@/components/hypotheses/UnsupportedDomainsPanel';

interface HypothesesTabProps {
  period: PeriodPreset;
  hypotheses: DashboardPayload['hypotheses'];
}

export function HypothesesTab({ period, hypotheses }: HypothesesTabProps) {
  const { view, setFunnelBasis } = useDashboardView();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <MultiMallPanel
          summary={hypotheses.multiMallSummary}
          distribution={hypotheses.multiMallDistribution}
        />
        <WishlistFunnelPanel
          data={hypotheses.funnel}
          basis={view.funnelBasis}
          period={period}
          onSelectBasis={setFunnelBasis}
        />
      </div>

      <MallAndCapturePanel
        mallPerformance={hypotheses.mallPerformance}
        captureShare={hypotheses.captureSourceShare}
        captureWeekly={hypotheses.captureSourceWeekly}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <ContextUsagePanel data={hypotheses.contextUsage} />
        </div>
        <div className="xl:col-span-7">
          <UnsupportedDomainsPanel domains={hypotheses.unsupportedDomains} />
        </div>
      </div>
    </div>
  );
}
