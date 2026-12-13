'use client';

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
import type { SeriesBucket } from '@/lib/filters';
import { formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi01DetailPanelProps {
  data: DashboardPayload['kpi01'];
  bucket: SeriesBucket;
  onSelectBucket: (bucket: SeriesBucket) => void;
}

export function Kpi01DetailPanel({ data, bucket, onSelectBucket }: Kpi01DetailPanelProps) {
  const series = bucket === 'day' ? data.dailySeries : data.weeklySeries;

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      {/* Header + 일별/주별 토글 (NAV-05: KPI-01 전용) */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-foreground">가입자 수 추이</h2>
            <InfoTooltip
              label="가입자 수 추이"
              content="누적선은 현재 활성 가입자 중 각 일·주까지 가입한 사람을 셉니다. 당시 활성 상태를 복원한 값은 아닙니다. 신규 가입은 선택 기간에 가입한 사람을 셉니다."
            />
          </div>
          <p className="text-xs text-muted-foreground">
            현재 활성 가입자를 가입 시점별로 누적한 그래프입니다. 당시의 실제 활성 가입자 수는
            아닙니다.
          </p>
        </div>

        <div
          role="group"
          aria-label="가입자 추이 단위"
          className="inline-flex items-center gap-0.5 rounded-xl bg-muted p-1"
        >
          {(
            [
              ['day', '일별'],
              ['week', '주별'],
            ] as const
          ).map(([key, label]) => {
            const selected = bucket === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectBucket(key)}
                className={`rounded-lg px-3 py-1.5 text-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  selected
                    ? 'bg-card font-semibold text-foreground shadow-xs'
                    : 'font-normal text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Summary Sub-cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-tile p-4">
          <p className="text-xs font-medium text-muted-foreground">전체 누적</p>
          <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
            {formatCount(data.snapshot.totalCount)}명
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            활성 {formatCount(data.snapshot.activeCount)}명 + 탈퇴{' '}
            {formatCount(data.snapshot.withdrawnCount)}명
          </p>
        </div>

        <div className="rounded-xl border border-border bg-tile p-4">
          <p className="text-xs font-medium text-muted-foreground">탈퇴 누적</p>
          <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
            {formatCount(data.snapshot.withdrawnCount)}명
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            전체 누적의 {formatPct(data.snapshot.withdrawnSharePct)}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-tile p-4">
          <p className="text-xs font-medium text-muted-foreground">기간 내 신규</p>
          <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
            {formatCount(data.newPeriod.currentCount)}명
          </p>
          <p
            className={`tabular-nums mt-1 text-xs ${
              data.newPeriod.deltaPct !== null && data.newPeriod.deltaPct >= 0
                ? 'font-medium text-success-foreground'
                : 'text-muted-foreground'
            }`}
          >
            {data.newPeriod.comparisonLabel}
          </p>
        </div>
      </div>

      {/* Dual-Axis Recharts ComposedChart */}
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

        {series.length === 0 ? (
          <EmptyState message="선택 기간에 표시할 가입자 추이 데이터가 없습니다." />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={[...series]}
                margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              >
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
                    const row = items[0].payload as (typeof series)[number];
                    return (
                      <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
                        <p className="font-semibold text-foreground">{row.label}</p>
                        <p className="tabular-nums mt-1 text-muted-foreground">
                          현재 활성 누적{' '}
                          <span className="font-semibold text-primary">
                            {formatCount(row.activeCumulativeProxy)}명
                          </span>
                        </p>
                        <p className="tabular-nums text-muted-foreground">
                          신규 가입{' '}
                          <span className="font-semibold text-foreground">
                            {formatCount(row.newSignups)}명
                          </span>
                        </p>
                      </div>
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

      {/* Signup Channels Breakdown */}
      <div className="space-y-3 border-t border-border pt-5">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-foreground">가입 채널 · 전체 누적</h3>
          <InfoTooltip
            label="가입 채널 · 전체 누적"
            content="가입 경로별 인원을 전체 누적 가입자 수로 나눕니다. 활성 회원과 탈퇴 회원을 모두 포함합니다."
          />
        </div>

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
