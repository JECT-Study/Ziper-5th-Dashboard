'use client';

import { ArrowRight } from 'lucide-react';
import type { DashboardPayload } from '@/lib/analytics/types';
import type { DashboardFilters } from '@/lib/filter-params';
import { useDashboardView } from '@/components/DashboardViewContext';
import { KpiCardsRow } from '@/components/overview/KpiCardsRow';
import { Kpi01DetailPanel } from '@/components/overview/Kpi01DetailPanel';
import { Kpi02DetailPanel } from '@/components/overview/Kpi02DetailPanel';
import { RetentionTrendPanel } from '@/components/shared/RetentionTrendPanel';
import { Kpi04DetailPanel } from '@/components/overview/Kpi04DetailPanel';
import { Kpi05DetailPanel } from '@/components/overview/Kpi05DetailPanel';

interface OverviewTabProps {
  filters: DashboardFilters;
  kpi01: DashboardPayload['kpi01'];
  kpi02: DashboardPayload['kpi02'];
  kpi03: DashboardPayload['kpi03'];
  kpi04: DashboardPayload['kpi04'];
  kpi05: DashboardPayload['kpi05'];
}

export function OverviewTab({
  filters,
  kpi01,
  kpi02,
  kpi03,
  kpi04,
  kpi05,
}: OverviewTabProps) {
  const { view, setSelectedKpi, setBucket, setTab } = useDashboardView();

  return (
    <div className="space-y-6">
      <KpiCardsRow
        filters={filters}
        kpi01={kpi01}
        kpi02={kpi02}
        kpi03={kpi03}
        kpi04={kpi04}
        kpi05={kpi05}
        selectedKpi={view.selectedKpi}
        onSelectKpi={setSelectedKpi}
      />

      {view.selectedKpi === 'KPI-01' ? (
        <Kpi01DetailPanel data={kpi01} bucket={view.bucket} onSelectBucket={setBucket} />
      ) : null}

      {view.selectedKpi === 'KPI-02' ? <Kpi02DetailPanel data={kpi02} /> : null}

      {view.selectedKpi === 'KPI-03' ? (
        <RetentionTrendPanel summary={kpi03.summary} firstSaveWeeks={kpi03.firstSaveWeeks} />
      ) : null}

      {view.selectedKpi === 'KPI-04' ? <Kpi04DetailPanel data={kpi04} /> : null}

      {view.selectedKpi === 'KPI-05' ? <Kpi05DetailPanel data={kpi05} /> : null}

      <section aria-label="상세 분석 탭 바로가기" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => setTab('retention')}
          className="group flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-left transition-all hover:border-primary/40 hover:bg-tile focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="space-y-1">
            <span className="block text-sm font-semibold text-foreground">지속 활용 자세히 보기</span>
            <span className="block text-xs text-muted-foreground">
              7일 이후 돌아온 사용자가 어떤 행동을 하는지, 행동 유형 4종의 비중을 확인합니다.
            </span>
          </span>
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowRight className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('hypotheses')}
          className="group flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-left transition-all hover:border-primary/40 hover:bg-tile focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="space-y-1">
            <span className="block text-sm font-semibold text-foreground">가설 검증 자세히 보기</span>
            <span className="block text-xs text-muted-foreground">
              멀티 쇼핑몰 저장 비율, 위시리스트 전환 퍼널, 미지원 도메인 Top 10과 맥락 활용률을
              봅니다.
            </span>
          </span>
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      </section>
    </div>
  );
}
