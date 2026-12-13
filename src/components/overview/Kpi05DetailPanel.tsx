'use client';

import { useMemo } from 'react';
import type { DashboardPayload } from '@/lib/analytics/types';
import { METRIC_COPY } from '@/lib/analytics/copy';
import { formatCount, formatPct } from '@/lib/format';
import { PanelHeader } from '@/components/ui/PanelHeader';
import { StatTile } from '@/components/ui/StatTile';
import { WeeklyBarTable, type WeeklyBarTableRow } from '@/components/ui/WeeklyBarTable';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi05DetailPanelProps {
  data: DashboardPayload['kpi05'];
}

export function Kpi05DetailPanel({ data }: Kpi05DetailPanelProps) {
  const { rate, firstLatency, weeklyRows } = data;

  const tableRows = useMemo<WeeklyBarTableRow[]>(
    () =>
      weeklyRows.map((row) => ({
        key: row.weekStart,
        rangeLabel: row.rangeLabel,
        badge: row.badge,
        barValue: row.eventCount,
        barValueLabel: `${formatCount(row.eventCount)}건`,
        barColor: 'var(--ziper-halo-series-click)',
        trailingCells: [{ text: `${formatCount(row.uniqueUsers)}명`, strong: true }],
      })),
    [weeklyRows],
  );

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <PanelHeader
        size="lg"
        title={METRIC_COPY.kpi05.detailTitle}
        tooltip={METRIC_COPY.kpi05.detailTooltip}
        subtitle={METRIC_COPY.kpi05.detailSubtitle}
      />

      {rate.savedCardCount === 0 ? (
        <EmptyState message="선택 기간에 저장된 상품이 없어 원본 이동률을 계산할 수 없습니다." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatTile
            label="상품 기준"
            value={formatPct(rate.cardCtrPct)}
            caption={`이동 ${formatCount(rate.openedCardCount)}개 / 저장 ${formatCount(rate.savedCardCount)}개`}
          />
          <StatTile
            label="사용자 기준"
            value={formatPct(rate.userConversionPct)}
            caption={`이동 ${formatCount(rate.openedUserCount)}명 / 저장 ${formatCount(rate.savedUserCount)}명`}
          />
          <StatTile
            label="최초 이동까지"
            value={firstLatency.formattedLabel ?? '—'}
            caption="저장 후 첫 이동까지 걸린 시간의 중앙값"
          />
        </div>
      )}

      <WeeklyBarTable
        rowsAsc={tableRows}
        weekColumnLabel="이동 발생 주간"
        barColumnLabel="원본 이동 건수"
        barAxisSegments={3}
        trailingHeaders={[{ label: '이동 고유 사용자', widthClass: 'w-32' }]}
        emptyMessage="선택 기간에 발생한 원본 쇼핑몰 이동 기록이 없습니다."
      />

      <p className="text-xs text-muted-foreground">
        주별 건수는 선택 기간에 발생한 이동(이전 저장 상품 포함)을 집계합니다. 같은 주에 여러 번
        이동해도 한 사람으로 셉니다. 주별 인원을 더하면 여러 주에 이동한 사람이 중복됩니다.
      </p>
    </section>
  );
}
