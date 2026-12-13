'use client';

import { Info } from 'lucide-react';
import type { ActionMixData } from '@/lib/analytics/types';
import { formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface ActionMixPanelProps {
  data: ActionMixData;
}

export function ActionMixPanel({ data }: ActionMixPanelProps) {
  const { periodTotalEvents, after7dTotalEvents, categories } = data;
  const isEmpty = periodTotalEvents === 0 && after7dTotalEvents === 0;

  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-foreground">돌아온 뒤에는 무엇을 하나요?</h2>
            <InfoTooltip
              label="돌아온 뒤에는 무엇을 하나요?"
              content="선택 기간에 발생한 전체 행동과, 그중 첫 저장 후 7일이 지난 뒤 기록한 행동을 비교합니다. 비중은 각 그룹의 전체 행동 건수로 나누고, 수행자는 중복을 뺍니다."
            />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            선택 기간 전체에 기록한 행동과 같은 기간 중 첫 저장 7일 이후에 발생한 행동을
            비교합니다.
          </p>
        </div>

        {isEmpty ? (
          <EmptyState message="선택 기간에 기록된 사용자 도메인 행동이 없습니다." />
        ) : (
          <>
            {/* Two 100% Stacked Comparison Bars */}
            <div className="space-y-4">
              {/* Bar 1: Selected Period All */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">선택 기간 전체</span>
                  <span className="tabular-nums font-medium text-muted-foreground">
                    {formatCount(periodTotalEvents)}건
                  </span>
                </div>
                <div className="flex h-8 w-full overflow-hidden rounded-lg bg-muted">
                  {categories.map((cat) => {
                    const width = cat.periodSharePct ?? 0;
                    if (width <= 0) return null;
                    return (
                      <div
                        key={cat.category}
                        title={`${cat.label}: ${formatCount(cat.periodCount)}건 (${formatPct(cat.periodSharePct)})`}
                        style={{ width: `${width}%`, backgroundColor: cat.colorVar }}
                        className="flex items-center justify-center overflow-hidden px-1 text-[11px] font-semibold text-white"
                      >
                        {width >= 11 ? formatPct(cat.periodSharePct) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bar 2: After 7d */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">첫 저장 7일 이후</span>
                  <span className="tabular-nums font-medium text-muted-foreground">
                    {formatCount(after7dTotalEvents)}건
                  </span>
                </div>
                {after7dTotalEvents === 0 ? (
                  <EmptyState
                    compact
                    message="선택 기간 중 첫 저장 7일 이후에 발생한 행동이 없습니다."
                  />
                ) : (
                  <div className="flex h-8 w-full overflow-hidden rounded-lg bg-muted">
                    {categories.map((cat) => {
                      const width = cat.after7dSharePct ?? 0;
                      if (width <= 0) return null;
                      return (
                        <div
                          key={cat.category}
                          title={`${cat.label}: ${formatCount(cat.after7dCount)}건 (${formatPct(cat.after7dSharePct)})`}
                          style={{ width: `${width}%`, backgroundColor: cat.colorVar }}
                          className="flex items-center justify-center overflow-hidden px-1 text-[11px] font-semibold text-white"
                        >
                          {width >= 11 ? formatPct(cat.after7dSharePct) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Category Breakdown Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 text-left font-medium">행동</th>
                    <th className="py-2 pr-3 text-right font-medium">선택 기간 건수 · 비중</th>
                    <th className="py-2 pr-3 text-right font-medium">수행자</th>
                    <th className="py-2 text-right font-medium">7일+ 건수 · 비중</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {categories.map((cat) => (
                    <tr key={cat.category} className="hover:bg-tile/60">
                      <td className="py-2.5 pr-3">
                        <span className="inline-flex items-center gap-2 font-semibold text-foreground">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: cat.colorVar }}
                            aria-hidden="true"
                          />
                          {cat.label}
                        </span>
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right text-foreground">
                        {formatCount(cat.periodCount)} · {formatPct(cat.periodSharePct)}
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right text-muted-foreground">
                        {formatCount(cat.periodUniqueUsers)}명
                      </td>
                      <td className="tabular-nums py-2.5 text-right font-semibold text-foreground">
                        {after7dTotalEvents === 0
                          ? '—'
                          : `${formatCount(cat.after7dCount)} · ${formatPct(cat.after7dSharePct)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Rediscovery Notice Banner */}
      <div className="flex items-center gap-2 rounded-xl border border-info-border bg-info px-3.5 py-2.5 text-xs text-info-foreground">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>재발견은 아직 집계하지 않습니다. 기능이 출시되면 자동으로 포함합니다.</span>
      </div>
    </section>
  );
}
