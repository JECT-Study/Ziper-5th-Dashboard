'use client';

import { useMemo } from 'react';
import type { DashboardPayload } from '@/lib/analytics/types';
import { METRIC_COPY } from '@/lib/analytics/copy';
import { formatCount, formatDecimal } from '@/lib/format';
import { PanelHeader } from '@/components/ui/PanelHeader';
import { StatTile } from '@/components/ui/StatTile';
import { WeeklyBarTable, type WeeklyBarTableRow } from '@/components/ui/WeeklyBarTable';

interface Kpi02DetailPanelProps {
  data: DashboardPayload['kpi02'];
}

export function Kpi02DetailPanel({ data }: Kpi02DetailPanelProps) {
  const { latestCompletedWeek, periodAverage, activeUserAverage, weeklyRows } = data;

  const tableRows = useMemo<WeeklyBarTableRow[]>(
    () =>
      weeklyRows.map((row) => ({
        key: row.weekStart,
        rangeLabel: row.rangeLabel,
        badge: row.badge,
        barValue: row.totalSavedCards,
        barValueLabel: `${formatCount(row.totalSavedCards)}건`,
        barColor: row.isCompleteWeek ? 'var(--primary)' : 'var(--ziper-halo-source-manual)',
        trailingCells: [
          { text: `${formatCount(row.activeSavers)}명` },
          {
            text: row.avgPerSaver === null ? '—' : `${formatDecimal(row.avgPerSaver, 1)}건`,
            strong: true,
          },
        ],
      })),
    [weeklyRows],
  );

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <PanelHeader
        size="lg"
        title={METRIC_COPY.kpi02.detailTitle}
        tooltip={METRIC_COPY.kpi02.detailTooltip}
        subtitle={METRIC_COPY.kpi02.detailSubtitle}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatTile
          label={`최근 완료 주 (${latestCompletedWeek.rangeLabel})`}
          value={
            latestCompletedWeek.avgPerSaver === null
              ? '—'
              : `${formatDecimal(latestCompletedWeek.avgPerSaver, 1)}건`
          }
          caption={`저장 ${formatCount(latestCompletedWeek.totalSavedCards)}건 ÷ 저장자 ${formatCount(latestCompletedWeek.activeSavers)}명`}
        />
        <StatTile
          label="기간 내 주간 평균 (7일 환산)"
          value={
            periodAverage.weeklyEquivalentAverage === null
              ? '—'
              : `${formatCount(periodAverage.weeklyEquivalentAverage)}건`
          }
          caption={`저장 ${formatCount(periodAverage.totalSavedCards)}건 ÷ ${periodAverage.equivalentWeeks.toFixed(2)}주 (조회 일수 ÷ 7)`}
        />
        <StatTile
          label="현재 활성 가입자당"
          value={
            activeUserAverage.avgPerActiveUser === null
              ? '—'
              : `${formatDecimal(activeUserAverage.avgPerActiveUser, 2)}건`
          }
          caption={`저장 ${formatCount(activeUserAverage.totalSavedCards)}건 ÷ 현재 활성 ${formatCount(activeUserAverage.activeUserBase)}명`}
        />
      </div>

      <WeeklyBarTable
        rowsAsc={tableRows}
        weekColumnLabel="저장 주간"
        barColumnLabel="총 저장"
        barAxisSegments={4}
        trailingHeaders={[
          { label: '활성 사용자', widthClass: 'w-28' },
          { label: '1인당 평균', widthClass: 'w-28' },
        ]}
        emptyMessage="선택 기간에 저장된 상품 주간 기록이 없습니다."
        minWidthClass="min-w-[640px]"
      />

      <p className="text-xs text-muted-foreground">
        대표값(‘최근 완료 주’·‘현재 활성 가입자당’)은 조회 기간과 무관하게 가장 최근 완료된 ISO
        주(지난 주)를 기준으로 표시합니다.
      </p>
    </section>
  );
}
