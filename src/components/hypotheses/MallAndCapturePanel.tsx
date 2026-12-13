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
import type {
  CaptureSourceShare,
  CaptureSourceWeeklyPoint,
  MallPerformanceRow,
} from '@/lib/analytics/types';
import { formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface MallAndCapturePanelProps {
  mallPerformance: readonly MallPerformanceRow[];
  captureShare: CaptureSourceShare;
  captureWeekly: readonly CaptureSourceWeeklyPoint[];
}

export function MallAndCapturePanel({
  mallPerformance,
  captureShare,
  captureWeekly,
}: MallAndCapturePanelProps) {
  const maxSaved = Math.max(1, ...mallPerformance.map((r) => r.savedCards));
  const totalSaved = mallPerformance.reduce((sum, r) => sum + r.savedCards, 0);

  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Left: Mall Performance Table */}
        <div className="space-y-4 xl:col-span-7">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-semibold text-foreground">쇼핑몰별 저장과 행동</h2>
              <InfoTooltip
                label="쇼핑몰별 저장과 행동"
                content="쇼핑몰별 재조회와 원본 이동은 선택 기간에 발생한 반복 기록도 셉니다. 원본 이동률은 선택 기간에 저장한 상품 중 한 번이라도 원본으로 이동한 상품 비율입니다."
              />
            </div>
            <p className="text-xs text-muted-foreground">
              재조회와 원본 이동 건수에는 반복 행동도 포함합니다. 이동률은 원본 이동이 있었던 상품
              수를 전체 저장 상품 수로 나눈 값입니다.
            </p>
          </div>

          {totalSaved === 0 ? (
            <EmptyState compact message="선택 기간에 저장된 쇼핑몰 상품 데이터가 없습니다." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2.5 pr-4 text-left font-medium">쇼핑몰</th>
                    <th className="w-24 py-2.5 pr-3 text-right font-medium">저장</th>
                    <th className="w-24 py-2.5 pr-3 text-right font-medium">재조회</th>
                    <th className="w-24 py-2.5 pr-3 text-right font-medium">원본 이동</th>
                    <th className="w-24 py-2.5 text-right font-medium">원본 이동률</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {mallPerformance.map((row) => {
                    const ratioPct = Math.round((row.savedCards / maxSaved) * 100);
                    return (
                      <tr key={row.mallGroup} className="hover:bg-tile/60">
                        <td className="py-3 pr-4">
                          <div className="space-y-1.5">
                            <span className="text-sm font-semibold text-foreground">
                              {row.mallGroup}
                            </span>
                            <div className="h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${ratioPct}%`,
                                  backgroundColor:
                                    row.mallGroup === '기타(미지원)'
                                      ? 'var(--ziper-halo-source-manual)'
                                      : 'var(--primary)',
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="tabular-nums py-3 pr-3 text-right font-semibold text-foreground">
                          {formatCount(row.savedCards)}건
                        </td>
                        <td className="tabular-nums py-3 pr-3 text-right text-muted-foreground">
                          {formatCount(row.revisitEvents)}건
                        </td>
                        <td className="tabular-nums py-3 pr-3 text-right text-muted-foreground">
                          {formatCount(row.originalOpenEvents)}건
                        </td>
                        <td className="tabular-nums py-3 text-right font-semibold text-primary">
                          {formatPct(row.originalOpenCtrPct)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Capture Source Share + Weekly Trend */}
        <div className="space-y-4 border-t border-border pt-6 xl:col-span-5 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-8">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-semibold text-foreground">저장 방식</h2>
              <InfoTooltip
                label="저장 방식"
                content="자동 추출과 수기 입력 건수를 각각 두 방식의 전체 저장 건수로 나눕니다. 막대는 주별 저장 건수입니다."
                align="right"
              />
            </div>
            <p className="tabular-nums text-xs text-muted-foreground">
              앱 자동 추출 {formatCount(captureShare.clientCount)}건 · 수기 입력{' '}
              {formatCount(captureShare.manualCount)}건
            </p>
          </div>

          {captureShare.totalCount === 0 ? (
            <EmptyState compact message="선택 기간에 저장된 상품이 없습니다." />
          ) : (
            <>
              {/* Share Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    <span className="h-2.5 w-2.5 rounded-xs bg-primary" aria-hidden="true" />
                    자동 추출 {formatPct(captureShare.clientSharePct)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: 'var(--ziper-halo-source-manual)' }}
                      aria-hidden="true"
                    />
                    수기 입력 {formatPct(captureShare.manualSharePct)}
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${captureShare.clientSharePct ?? 0}%` }}
                  />
                  <div
                    className="h-full"
                    style={{
                      width: `${captureShare.manualSharePct ?? 0}%`,
                      backgroundColor: 'var(--ziper-halo-source-manual)',
                    }}
                  />
                </div>
              </div>

              {/* Weekly Stacked Bar Chart */}
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[...captureWeekly]}
                    margin={{ top: 8, right: 4, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="shortLabel"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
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
                        const row = items[0].payload as CaptureSourceWeeklyPoint;
                        return (
                          <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
                            <p className="font-semibold text-foreground">{row.shortLabel} 주</p>
                            <p className="tabular-nums mt-1 text-muted-foreground">
                              자동 추출{' '}
                              <span className="font-semibold text-primary">
                                {formatCount(row.clientCount)}건
                              </span>
                            </p>
                            <p className="tabular-nums text-muted-foreground">
                              수기 입력{' '}
                              <span className="font-semibold text-foreground">
                                {formatCount(row.manualCount)}건 ({formatPct(row.manualSharePct)})
                              </span>
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="clientCount"
                      stackId="src"
                      fill="var(--primary)"
                      maxBarSize={32}
                    />
                    <Bar
                      dataKey="manualCount"
                      stackId="src"
                      fill="var(--ziper-halo-source-manual)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Manual Share Per Week Strip */}
              <div className="grid grid-cols-2 gap-1.5 text-center sm:grid-cols-[repeat(auto-fit,minmax(64px,1fr))]">
                {captureWeekly.map((w) => (
                  <div key={w.weekStart} className="rounded-lg bg-tile px-1.5 py-1">
                    <p className="tabular-nums text-[10px] text-subtle">{w.shortLabel}</p>
                    <p className="tabular-nums text-xs font-semibold text-foreground">
                      {formatPct(w.manualSharePct)}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                막대는 저장 건수, 아래 숫자는 수기 입력 비중입니다.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
