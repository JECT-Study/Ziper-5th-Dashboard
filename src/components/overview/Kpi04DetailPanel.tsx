'use client';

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
import { formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi04DetailPanelProps {
  data: DashboardPayload['kpi04'];
}

export function Kpi04DetailPanel({ data }: Kpi04DetailPanelProps) {
  const { rate, totalEvents, weeklyEvents } = data;
  const days = rate.revisitDays;

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold text-foreground">
            저장 {days}일 후 상품 재조회율
          </h2>
          <InfoTooltip
            label={`저장 ${days}일 후 상품 재조회율`}
            content={`저장한 지 ${days}일이 지난 상품과 그 상품을 저장한 사람이 기준입니다. ${days}일이 지난 뒤 상세 화면을 다시 열었는지 상품·사용자별로 한 번씩 셉니다.`}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          선택 기간에 저장한 상품 중 {days}일 이상 지난 상품만 분모에 포함합니다. 그중 저장 {days}일
          뒤부터 상세 화면을 다시 연 상품을 재조회로 셉니다.
        </p>
      </div>

      {/* Rate Summary (or Q1/Q8 Empty State when matureCardCount === 0) */}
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
          <div className="rounded-xl border border-border bg-tile p-4">
            <p className="text-xs font-medium text-muted-foreground">상품 기준</p>
            <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
              {formatPct(rate.cardRatePct)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              재조회 상품 {formatCount(rate.revisitedCardCount)}개 / {days}일 경과 상품{' '}
              {formatCount(rate.matureCardCount)}개
            </p>
          </div>

          <div className="rounded-xl border border-border bg-tile p-4">
            <p className="text-xs font-medium text-muted-foreground">사용자 기준</p>
            <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
              {formatPct(rate.userRatePct)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              재조회 사용자 {formatCount(rate.revisitedUserCount)}명 / {days}일 경과 상품 보유자{' '}
              {formatCount(rate.matureUserCount)}명
            </p>
          </div>
        </div>
      )}

      {/* Weekly Revisit Events Chart (viewed_at 기준, 주별 고정 NAV-05) */}
      <div className="space-y-3 border-t border-border pt-5">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-foreground">
            주별 재조회 이벤트 · {formatCount(totalEvents)}건
          </h3>
          <InfoTooltip
            label="주별 재조회 이벤트"
            content={`선택 기간 동안 발생한(viewed_at 기준) 저장 ${days}일 경과 상품 상세 조회 건수를 주별로 셉니다. 같은 상품을 여러 번 열면 모두 포함합니다.`}
          />
        </div>

        {weeklyEvents.length === 0 ? (
          <EmptyState compact message="선택 기간에 발생한 재조회 이벤트가 없습니다." />
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...weeklyEvents]}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
              >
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
                    const row = items[0].payload as (typeof weeklyEvents)[number];
                    return (
                      <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
                        <p className="font-semibold text-foreground">{row.rangeLabel}</p>
                        <p className="tabular-nums mt-1 text-muted-foreground">
                          재조회 이벤트{' '}
                          <span className="font-semibold text-primary">
                            {formatCount(row.eventCount)}건
                          </span>
                        </p>
                      </div>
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
