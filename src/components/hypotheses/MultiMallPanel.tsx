'use client';

import type { MultiMallDistributionRow, MultiMallSummary } from '@/lib/analytics/types';
import { formatCount, formatDecimal, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface MultiMallPanelProps {
  summary: MultiMallSummary;
  distribution: readonly MultiMallDistributionRow[];
}

export function MultiMallPanel({ summary, distribution }: MultiMallPanelProps) {
  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-foreground">
              두 곳 이상에서 상품을 저장한 사람
            </h2>
            <InfoTooltip
              label="두 곳 이상에서 상품을 저장한 사람"
              content="상품을 2건 이상 저장한 사람이 기준입니다. 서로 다른 쇼핑몰 2곳 이상과 3곳 이상에서 저장한 사람의 비율을 각각 계산합니다."
            />
          </div>
          <p className="tabular-nums text-xs text-muted-foreground">
            상품을 2건 이상 저장한 {formatCount(summary.eligibleUserCount)}명 기준
          </p>
        </div>

        {summary.eligibleUserCount === 0 ? (
          <EmptyState message="선택 기간에 상품을 2건 이상 저장한 사용자가 아직 없습니다." />
        ) : (
          <>
            {/* Hero Metric */}
            <div className="rounded-xl border border-border bg-tile p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="tabular-nums text-3xl font-semibold tracking-tight text-foreground">
                    {formatPct(summary.twoPlusRatePct)}
                  </span>
                  <span className="tabular-nums text-sm font-medium text-muted-foreground">
                    {formatCount(summary.twoPlusUserCount)} /{' '}
                    {formatCount(summary.eligibleUserCount)}명
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <span className="tabular-nums inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
                  3곳 이상 {formatPct(summary.threePlusRatePct)} ·{' '}
                  {formatCount(summary.threePlusUserCount)}명
                </span>
                <span className="tabular-nums inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
                  1인당 평균 {formatDecimal(summary.avgMallCount, 1)}곳
                </span>
              </div>
            </div>

            {/* 1 / 2 / 3 / 4+ Mall Count Distribution */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-muted-foreground">저장 쇼핑몰 개수 분포</p>
              {distribution.map((row) => {
                const isMulti = row.bucketLabel !== '1곳';
                return (
                  <div key={row.bucketLabel} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`font-semibold ${
                          isMulti ? 'text-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        {row.bucketLabel}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatCount(row.userCount)}명 ·{' '}
                        <span className={isMulti ? 'font-semibold text-foreground' : ''}>
                          {formatPct(row.sharePct)}
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${row.sharePct ?? 0}%`,
                          backgroundColor: isMulti ? 'var(--primary)' : 'var(--secondary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
