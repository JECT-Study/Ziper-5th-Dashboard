'use client';

import { useMemo } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardPayload } from '@/lib/analytics/types';
import type { SeriesBucket } from '@/lib/filter-params';
import { METRIC_COPY } from '@/lib/analytics/copy';
import { formatCount, formatPct } from '@/lib/format';
import { PanelHeader } from '@/components/ui/PanelHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatTile } from '@/components/ui/StatTile';
import { ChartTooltipCard } from '@/components/ui/ChartTooltipCard';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi01DetailPanelProps {
  data: DashboardPayload['kpi01'];
  bucket: SeriesBucket;
  onSelectBucket: (bucket: SeriesBucket) => void;
}

const BUCKET_OPTIONS = [
  { value: 'day' as const, label: '일별' },
  { value: 'week' as const, label: '주별' },
];

export function Kpi01DetailPanel({ data, bucket, onSelectBucket }: Kpi01DetailPanelProps) {
  const chartData = useMemo(
    () => [...(bucket === 'day' ? data.dailySeries : data.weeklySeries)],
    [bucket, data.dailySeries, data.weeklySeries],
  );

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <PanelHeader
        size="lg"
        title={METRIC_COPY.kpi01.detailTitle}
        tooltip={METRIC_COPY.kpi01.detailTooltip}
        subtitle={METRIC_COPY.kpi01.detailSubtitle}
        action={
          <SegmentedControl
            ariaLabel="가입자 추이 단위"
            options={BUCKET_OPTIONS}
            value={bucket}
            onChange={onSelectBucket}
            paddingClass="px-3 py-1.5"
          />
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatTile
          label="전체 누적"
          value={`${formatCount(data.snapshot.totalCount)}명`}
          caption={`활성 ${formatCount(data.snapshot.activeCount)}명 + 탈퇴 ${formatCount(data.snapshot.withdrawnCount)}명`}
        />
        <StatTile
          label="탈퇴 누적"
          value={`${formatCount(data.snapshot.withdrawnCount)}명`}
          caption={`전체 누적의 ${formatPct(data.snapshot.withdrawnSharePct)}`}
        />
        <StatTile
          label="기간 내 신규"
          value={`${formatCount(data.newPeriod.currentCount)}명`}
          caption={data.newPeriod.comparisonLabel}
          captionTone={
            data.newPeriod.deltaPct !== null && data.newPeriod.deltaPct >= 0
              ? 'success'
              : 'muted'
          }
        />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
              현재 활성 가입자 누적 · 왼쪽 축
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: 'var(--ziper-halo-series-view-soft)' }}
                aria-hidden="true"
              />
              신규 가입 · 오른쪽 축
            </span>
          </div>
          <span className="tabular-nums font-medium text-foreground">
            최신 활성 누적 {formatCount(data.snapshot.activeCount)}명
          </span>
        </div>

        {chartData.length === 0 ? (
          <EmptyState message="선택 기간에 표시할 가입자 추이 데이터가 없습니다." />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                />
                <YAxis
                  yAxisId="left"
                  axisLine={false}
                  tickLine={false}
                  domain={['auto', 'auto']}
                  tickFormatter={(v: number) => formatCount(v)}
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatCount(v)}
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
                <Tooltip
                  content={({ active, payload: items }) => {
                    if (!active || !items || items.length === 0) return null;
                    const row = items[0].payload as (typeof chartData)[number];
                    return (
                      <ChartTooltipCard
                        title={row.label}
                        rows={[
                          {
                            label: '현재 활성 누적',
                            value: `${formatCount(row.activeCumulativeProxy)}명`,
                            emphasize: true,
                          },
                          { label: '신규 가입', value: `${formatCount(row.newSignups)}명` },
                        ]}
                      />
                    );
                  }}
                />
                <Bar
                  yAxisId="right"
                  dataKey="newSignups"
                  fill="var(--ziper-halo-series-view-soft)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="activeCumulativeProxy"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: 'var(--primary)', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-border pt-5">
        <PanelHeader
          as="h3"
          size="sm"
          title={METRIC_COPY.kpi01.channelsTitle}
          tooltip={METRIC_COPY.kpi01.channelsTooltip}
        />

        {data.snapshot.totalCount === 0 ? (
          <EmptyState compact message="아직 누적 가입자 데이터가 없습니다." />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.channels.map((ch) => (
              <div key={ch.provider} className="rounded-xl border border-border bg-tile p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">{ch.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatCount(ch.count)}명 · {formatPct(ch.sharePct)}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${ch.sharePct ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
