'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import { computeNiceBarAxis, formatCount, formatDecimal } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface Kpi02DetailPanelProps {
  data: DashboardPayload['kpi02'];
}

export function Kpi02DetailPanel({ data }: Kpi02DetailPanelProps) {
  const { latestCompletedWeek, periodAverage, activeUserAverage, weeklyRows } = data;
  const axis = computeNiceBarAxis(
    weeklyRows.map((row) => row.totalSavedCards),
    4,
  );

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold text-foreground">주간 평균 상품 저장 수</h2>
          <InfoTooltip
            label="주간 평균 상품 저장 수"
            content="주간 저장 건수를 그 주에 저장한 사람 수로 나눕니다. 활성 가입자당 평균은 그 주까지 가입한 현재 활성 가입자 수를 기준으로 계산합니다."
          />
        </div>
        <p className="text-xs text-muted-foreground">
          한 주는 월요일부터 일요일까지입니다(KST). 휴지통에 있는 상품도 저장 건수에 넣습니다.
        </p>
      </div>

      {/* Top 3 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-tile p-4">
          <p className="text-xs font-medium text-muted-foreground">
            최근 완료 주 ({latestCompletedWeek.rangeLabel})
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
            {latestCompletedWeek.avgPerSaver === null
              ? '—'
              : `${formatDecimal(latestCompletedWeek.avgPerSaver, 1)}건`}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            저장 {formatCount(latestCompletedWeek.totalSavedCards)}건 ÷ 저장자{' '}
            {formatCount(latestCompletedWeek.activeSavers)}명
          </p>
        </div>

        <div className="rounded-xl border border-border bg-tile p-4">
          <p className="text-xs font-medium text-muted-foreground">기간 내 주간 평균 (7일 환산)</p>
          <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
            {periodAverage.weeklyEquivalentAverage === null
              ? '—'
              : `${formatCount(periodAverage.weeklyEquivalentAverage)}건`}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            저장 {formatCount(periodAverage.totalSavedCards)}건 ÷{' '}
            {periodAverage.equivalentWeeks.toFixed(2)}주 (조회 일수 ÷ 7)
          </p>
        </div>

        <div className="rounded-xl border border-border bg-tile p-4">
          <p className="text-xs font-medium text-muted-foreground">현재 활성 가입자당</p>
          <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">
            {activeUserAverage.avgPerActiveUser === null
              ? '—'
              : `${formatDecimal(activeUserAverage.avgPerActiveUser, 2)}건`}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            저장 {formatCount(activeUserAverage.totalSavedCards)}건 ÷ 현재 활성{' '}
            {formatCount(activeUserAverage.activeUserBase)}명
          </p>
        </div>
      </div>

      {/* Weekly Trend Table (weekStart desc + common 0-based scale) */}
      {weeklyRows.length === 0 ? (
        <EmptyState message="선택 기간에 저장된 상품 주간 기록이 없습니다." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                <th className="w-44 py-2.5 pr-4 text-left font-medium">저장 주간</th>
                <th className="py-2.5 pr-6 text-left font-medium">
                  <div className="flex flex-col gap-1">
                    <span>총 저장</span>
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
                <th className="w-28 py-2.5 pr-4 text-right font-medium">활성 사용자</th>
                <th className="w-28 py-2.5 text-right font-medium">1인당 평균</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {weeklyRows.map((row) => {
                const barWidthPct =
                  axis.max > 0 ? Math.min(100, (row.totalSavedCards / axis.max) * 100) : 0;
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
                              backgroundColor: row.isCompleteWeek
                                ? 'var(--primary)'
                                : 'var(--ziper-halo-source-manual)',
                            }}
                          />
                        </div>
                        <span className="tabular-nums w-16 text-right text-xs font-semibold text-foreground">
                          {formatCount(row.totalSavedCards)}건
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums py-3 pr-4 text-right text-xs text-muted-foreground">
                      {formatCount(row.activeSavers)}명
                    </td>
                    <td className="tabular-nums py-3 text-right text-xs font-semibold text-foreground">
                      {row.avgPerSaver === null ? '—' : `${formatDecimal(row.avgPerSaver, 1)}건`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        대표값(‘최근 완료 주’·‘현재 활성 가입자당’)은 조회 기간과 무관하게 가장 최근 완료된 ISO
        주(지난 주)를 기준으로 표시합니다.
      </p>
    </section>
  );
}
