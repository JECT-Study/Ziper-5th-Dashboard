'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardPayload } from '@/lib/analytics/types';
import { METRIC_COPY } from '@/lib/analytics/copy';
import { formatCount, formatPct } from '@/lib/format';
import { PanelHeader } from '@/components/ui/PanelHeader';
import { StatTile } from '@/components/ui/StatTile';
import { ChartTooltipCard } from '@/components/ui/ChartTooltipCard';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi04DetailPanelProps {
  data: DashboardPayload['kpi04'];
}

export function Kpi04DetailPanel({ data }: Kpi04DetailPanelProps) {
  const { rate, totalEvents, weeklyEvents } = data;
  const days = rate.revisitDays;
  const chartData = useMemo(() => [...weeklyEvents], [weeklyEvents]);

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <PanelHeader
        size="lg"
        title={METRIC_COPY.kpi04.title(days)}
        tooltip={METRIC_COPY.kpi04.rateTooltip(days)}
        subtitle={`선택 기간에 저장한 상품 중 ${days}일 이상 지난 상품만 분모에 포함합니다. 그중 저장 ${days}일 뒤부터 상세 화면을 다시 연 상품을 재조회로 셉니다.`}
      />

      {rate.matureCardCount === 0 ? (
        <EmptyState
          title={`저장 ${days}일 경과 성숙 모수 없음`}
          message={
            rate.emptyReason ??
            `선택 기간에 저장한 상품은 아직 ${days}일이 지나지 않아 재조회율을 계산할 수 없습니다.`
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <StatTile
            label="상품 기준"
            value={formatPct(rate.cardRatePct)}
            caption={`재조회 상품 ${formatCount(rate.revisitedCardCount)}개 / ${days}일 경과 상품 ${formatCount(rate.matureCardCount)}개`}
          />
          <StatTile
            label="사용자 기준"
            value={formatPct(rate.userRatePct)}
            caption={`재조회 사용자 ${formatCount(rate.revisitedUserCount)}명 / ${days}일 경과 상품 보유자 ${formatCount(rate.matureUserCount)}명`}
          />
        </div>
      )}

      <div className="space-y-3 border-t border-border pt-5">
        <PanelHeader
          as="h3"
          size="sm"
          title={`주별 재조회 이벤트 · ${formatCount(totalEvents)}건`}
          tooltip={METRIC_COPY.kpi04.eventsTooltip(days)}
          tooltipLabel="주별 재조회 이벤트"
        />

        {chartData.length === 0 ? (
          <EmptyState compact message="선택 기간에 발생한 재조회 이벤트가 없습니다." />
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="rangeLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
                <Tooltip
                  cursor={{ fill: 'var(--tile)' }}
                  content={({ active, payload: items }) => {
                    if (!active || !items || items.length === 0) return null;
                    const row = items[0].payload as (typeof chartData)[number];
                    return (
                      <ChartTooltipCard
                        title={row.rangeLabel}
                        rows={[
                          {
                            label: '재조회 이벤트',
                            value: `${formatCount(row.eventCount)}건`,
                            emphasize: true,
                          },
                        ]}
                      />
                    );
                  }}
                />
                <Bar
                  dataKey="eventCount"
                  fill="var(--primary)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          재조회율은 중복을 뺀 상품과 사용자를 기준으로 계산합니다. 주별 건수는 선택 기간에 발생한
          이벤트(이전 저장 상품 포함)를 집계하며, 같은 상품을 여러 번 다시 본 기록도 포함합니다.
        </p>
      </div>
    </section>
  );
}
