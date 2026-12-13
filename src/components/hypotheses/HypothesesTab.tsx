'use client';

import type { DashboardInteractiveControls } from '@/components/shell/DashboardShell';
import { MultiMallPanel } from '@/components/hypotheses/MultiMallPanel';
import { WishlistFunnelPanel } from '@/components/hypotheses/WishlistFunnelPanel';
import { MallAndCapturePanel } from '@/components/hypotheses/MallAndCapturePanel';
import { ContextUsagePanel } from '@/components/hypotheses/ContextUsagePanel';
import { UnsupportedDomainsPanel } from '@/components/hypotheses/UnsupportedDomainsPanel';

interface HypothesesTabProps {
  controls: DashboardInteractiveControls;
}

export function HypothesesTab({ controls }: HypothesesTabProps) {
  const { payload, view, onSelectFunnelBasis } = controls;
  const { hypotheses, filters } = payload;

  return (
    <div className="space-y-6">
      {/* Row 1: HYP-01 Multi-Mall + HYP-03 Wishlist Funnel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <MultiMallPanel
          summary={hypotheses.multiMallSummary}
          distribution={hypotheses.multiMallDistribution}
        />
        <WishlistFunnelPanel
          data={hypotheses.funnel}
          basis={view.funnelBasis}
          period={filters.period}
          onSelectBasis={onSelectFunnelBasis}
        />
      </div>

      {/* Row 2: HYP-02 Mall Performance + Capture Source Share/Weekly */}
      <MallAndCapturePanel
        mallPerformance={hypotheses.mallPerformance}
        captureShare={hypotheses.captureSourceShare}
        captureWeekly={hypotheses.captureSourceWeekly}
      />

      {/* Row 3: HYP-04 Context Usage + HYP-02 Unsupported Domains Top 10 */}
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
