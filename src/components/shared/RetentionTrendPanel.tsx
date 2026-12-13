'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RetentionFirstSaveWeekRow, RetentionSummary } from '@/lib/analytics/types';
import { METRIC_COPY } from '@/lib/analytics/copy';
import { formatCount, formatPct } from '@/lib/format';
import { PanelHeader } from '@/components/ui/PanelHeader';
import { ChartTooltipCard } from '@/components/ui/ChartTooltipCard';
import { EmptyState } from '@/components/ui/EmptyState';

interface RetentionTrendPanelProps {
  summary: RetentionSummary;
  firstSaveWeeks: readonly RetentionFirstSaveWeekRow[];
}

/**
 * sharedPanelKey: "kpi-03.retention-trend"
 * 개요 탭의 KPI-03 하단 상세 슬롯과 지속 활용 탭 최상단에서 동일하게 재사용한다.
 */
export function RetentionTrendPanel({ summary, firstSaveWeeks }: RetentionTrendPanelProps) {
  const chartData = useMemo(
    () =>
      firstSaveWeeks.map((row) => ({
        rangeLabel: row.rangeLabel,
        rate: row.isMatured && row.returnRatePct !== null ? row.returnRatePct : 0,
        isMatured: row.isMatured,
        returnedUserCount: row.returnedUserCount,
        matureUserCount: row.matureUserCount,
        returnRatePct: row.returnRatePct,
      })),
    [firstSaveWeeks],
  );

  const unmaturedWeek = firstSaveWeeks.find((w) => !w.isMatured);

  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Summary */}
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 lg:col-span-4 lg:border-r lg:border-b-0 lg:pr-6 lg:pb-0">
          <div className="space-y-3">
            <PanelHeader
              title={METRIC_COPY.kpi03.panelTitle}
              tooltip={METRIC_COPY.kpi03.summaryTooltip}
            />

            {summary.returnRatePct === null ? (
              <div className="space-y-1.5">
                <p className="tabular-nums text-4xl font-semibold tracking-tight text-muted-foreground">
                  —
                </p>
                <p className="text-xs font-medium text-muted-foreground">7일 경과 성숙 모수 없음</p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="tabular-nums text-4xl font-semibold tracking-tight text-foreground">
                  {formatPct(summary.returnRatePct)}
                </p>
                <p className="tabular-nums text-sm font-medium text-muted-foreground">
                  첫 저장 후 7일이 지난 {formatCount(summary.matureUserCount)}명 중{' '}
                  <span className="font-semibold text-foreground">
                    {formatCount(summary.returnedUserCount)}명
                  </span>
                </p>
              </div>
            )}
          </div>

          <p className="rounded-xl bg-tile px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
            첫 저장 후 7일이 지난 뒤 저장·상세 조회·쇼핑몰 이동·정리 중 하나라도 한 사람을 셉니다.
            앱만 연 경우는 제외합니다.
          </p>
        </div>

        {/* Right First-Save Weekly Trend */}
        <div className="space-y-4 lg:col-span-8">
          <PanelHeader
            as="h3"
            title={METRIC_COPY.kpi03.weeklyTitle}
            tooltip={METRIC_COPY.kpi03.weeklyTooltip}
            subtitle={`첫 저장 후 7일이 지난 사람만 주별 집계에 포함합니다.${
              unmaturedWeek
                ? ` ${unmaturedWeek.rangeLabel} 주는 아직 7일이 지나지 않아 집계하지 않습니다.`
                : ''
            }`}
          />

          {summary.matureUserCount === 0 ? (
            <EmptyState
              message={
                summary.emptyReason ??
                '선택 기간에 7일 이상 경과한 최초 저장 주가 없어 추이를 표시할 수 없습니다.'
              }
            />
          ) : (
            <>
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
                      domain={[0, 60]}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--tile)' }}
                      content={({ active, payload: items }) => {
                        if (!active || !items || items.length === 0) return null;
                        const row = items[0].payload as (typeof chartData)[number];
                        return row.isMatured ? (
                          <ChartTooltipCard
                            title={row.rangeLabel}
                            rows={[
                              {
                                label: '재방문율',
                                value: `${formatPct(row.returnRatePct)} (${formatCount(row.returnedUserCount)} / ${formatCount(row.matureUserCount)}명)`,
                                emphasize: true,
                              },
                            ]}
                          />
                        ) : (
                          <ChartTooltipCard title={row.rangeLabel} note="7일 미경과 (집계 제외)" />
                        );
                      }}
                    />
                    <Bar dataKey="rate" radius={[6, 6, 0, 0]} maxBarSize={44}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.rangeLabel}
                          fill={entry.isMatured ? 'var(--primary)' : 'var(--secondary)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(115px,1fr))]">
                {firstSaveWeeks.map((week) => (
                  <div
                    key={week.weekStart}
                    className={`rounded-xl border px-3 py-2 text-center ${
                      week.isMatured
                        ? 'border-border bg-tile'
                        : 'border-dashed border-border bg-muted/50'
                    }`}
                  >
                    <p className="tabular-nums text-xs font-semibold text-foreground">
                      {week.rangeLabel}
                    </p>
                    <p
                      className={`tabular-nums mt-0.5 text-sm font-semibold ${
                        week.isMatured ? 'text-primary' : 'text-muted-foreground'
                      }`}
                    >
                      {week.isMatured ? formatPct(week.returnRatePct) : '—'}
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-muted-foreground">
                      {week.isMatured
                        ? `${formatCount(week.returnedUserCount)} / ${formatCount(week.matureUserCount)}명`
                        : '7일 미경과'}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
