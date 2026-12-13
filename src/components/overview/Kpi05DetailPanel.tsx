'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import { computeNiceBarAxis, formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi05DetailPanelProps {
  data: DashboardPayload['kpi05'];
}

export function Kpi05DetailPanel({ data }: Kpi05DetailPanelProps) {
  const { rate, firstLatency, weeklyRows } = data;
  const axis = computeNiceBarAxis(
    weeklyRows.map((r) => r.eventCount),
    3,
  );

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold text-foreground">상품 저장 후 원본 쇼핑몰 이동률</h2>
          <InfoTooltip
            label="상품 저장 후 원본 쇼핑몰 이동률"
            content="원본 이동률은 선택 기간에 저장한 상품·사용자 중 한 번이라도 원본으로 이동한 비율입니다. 최초 이동까지의 시간은 상품별 저장~첫 이동 간격의 중앙값입니다."
          />
        </div>
        <p className="text-xs text-muted-foreground">
          원본 쇼핑몰로 한 번이라도 이동한 기록이 있는 상품과 사용자를 따로 셉니다.
        </p>
      </div>

      {/* Top 3 Summary Cards */}
      {rate.savedCardCount === 0 ? (
        <EmptyState message="선택 기간에 저장된 상품이 없어 원본 이동률을 계산할 수 없습니다." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-border bg-tile p-4">
            <p className="text-xs font-medium text-muted-foreground">상품 기준</p>
            <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
              {formatPct(rate.cardCtrPct)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              이동 {formatCount(rate.openedCardCount)}개 / 저장 {formatCount(rate.savedCardCount)}개
            </p>
          </div>

          <div className="rounded-xl border border-border bg-tile p-4">
            <p className="text-xs font-medium text-muted-foreground">사용자 기준</p>
            <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
              {formatPct(rate.userConversionPct)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              이동 {formatCount(rate.openedUserCount)}명 / 저장 {formatCount(rate.savedUserCount)}명
            </p>
          </div>

          <div className="rounded-xl border border-border bg-tile p-4">
            <p className="text-xs font-medium text-muted-foreground">최초 이동까지</p>
            <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
              {firstLatency.formattedLabel ?? '—'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              저장 후 첫 이동까지 걸린 시간의 중앙값
            </p>
          </div>
        </div>
      )}

      {/* Weekly Original Open Table (weekStart desc, viewed_at 기준, 주별 고정) */}
      {weeklyRows.length === 0 ? (
        <EmptyState compact message="선택 기간에 발생한 원본 쇼핑몰 이동 기록이 없습니다." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                <th className="w-44 py-2.5 pr-4 text-left font-medium">이동 발생 주간</th>
                <th className="py-2.5 pr-6 text-left font-medium">
                  <div className="flex flex-col gap-1">
                    <span>원본 이동 건수</span>
                    <div className="flex items-center gap-3">
                      <div className="tabular-nums flex flex-1 justify-between text-[10px] font-normal text-subtle">
                        {axis.ticks.map((tick) => (
                          <span key={tick}>{formatCount(tick)}</span>
                        ))}
                      </div>
                      <span className="w-16 shrink-0" aria-hidden="true" />
                    </div>
                  </div>
                </th>
                <th className="w-32 py-2.5 text-right font-medium">이동 고유 사용자</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {weeklyRows.map((row) => {
                const barWidthPct =
                  axis.max > 0 ? Math.min(100, (row.eventCount / axis.max) * 100) : 0;
                return (
                  <tr key={row.weekStart} className="hover:bg-tile/60">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-14 shrink-0">
                          {row.badge === 'this-week' ? (
                            <span className="rounded-full bg-info px-2 py-0.5 text-[11px] font-semibold text-info-foreground">
                              이번 주
                            </span>
                          ) : row.badge === 'last-week' ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                              지난 주
                            </span>
                          ) : null}
                        </span>
                        <span className="tabular-nums font-semibold text-foreground">
                          {row.rangeLabel}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-6">
                      <div className="flex items-center gap-3">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${barWidthPct}%`,
                              backgroundColor: 'var(--ziper-halo-series-click)',
                            }}
                          />
                        </div>
                        <span className="tabular-nums w-16 text-right text-xs font-semibold text-foreground">
                          {formatCount(row.eventCount)}건
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums py-3 text-right text-xs font-semibold text-foreground">
                      {formatCount(row.uniqueUsers)}명
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        주별 건수는 선택 기간에 발생한 이동(이전 저장 상품 포함)을 집계합니다. 같은 주에 여러 번
        이동해도 한 사람으로 셉니다. 주별 인원을 더하면 여러 주에 이동한 사람이 중복됩니다.
      </p>
    </section>
  );
}
