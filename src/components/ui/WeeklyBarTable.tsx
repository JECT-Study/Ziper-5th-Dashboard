'use client';

import { useMemo } from 'react';
import { computeNiceBarAxis, formatCount } from '@/lib/format';
import { EmptyState } from '@/components/ui/EmptyState';

export interface WeeklyBarTableRow {
  key: string;
  rangeLabel: string;
  badge: 'this-week' | 'last-week' | null;
  barValue: number;
  barValueLabel: string;
  barColor: string;
  trailingCells: readonly {
    text: string;
    strong?: boolean;
  }[];
}

interface WeeklyBarTableProps {
  /** 오름차순(weekStart ASC) 행 목록 — 표는 최신순(desc)으로 정렬해 표시한다 (PRD §5.1). */
  rowsAsc: readonly WeeklyBarTableRow[];
  weekColumnLabel: string;
  barColumnLabel: string;
  barAxisSegments?: number;
  trailingHeaders: readonly { label: string; widthClass?: string }[];
  emptyMessage: string;
  minWidthClass?: string;
}

/**
 * KPI-02 · KPI-05 공용 최신순 주간 막대 표 (D3 정수 눈금 + D4 막대-눈금 정렬 단일 구현)
 */
export function WeeklyBarTable({
  rowsAsc,
  weekColumnLabel,
  barColumnLabel,
  barAxisSegments = 4,
  trailingHeaders,
  emptyMessage,
  minWidthClass = 'min-w-[600px]',
}: WeeklyBarTableProps) {
  const displayRows = useMemo(() => [...rowsAsc].reverse(), [rowsAsc]);
  const axis = useMemo(
    () =>
      computeNiceBarAxis(
        rowsAsc.map((r) => r.barValue),
        barAxisSegments,
      ),
    [rowsAsc, barAxisSegments],
  );

  if (displayRows.length === 0) {
    return <EmptyState compact message={emptyMessage} />;
  }

  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${minWidthClass} border-collapse text-sm`}>
        <thead>
          <tr className="border-b border-border text-xs font-medium text-muted-foreground">
            <th className="w-44 py-2.5 pr-4 text-left font-medium">{weekColumnLabel}</th>
            <th className="py-2.5 pr-6 text-left font-medium">
              <div className="flex flex-col gap-1">
                <span>{barColumnLabel}</span>
                {/* D4: body 셀(flex-1 막대 + gap-3 + w-16 라벨)과 동일한 폭 정렬 */}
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
            {trailingHeaders.map((header) => (
              <th
                key={header.label}
                className={`${header.widthClass ?? 'w-28'} py-2.5 pl-3 text-right font-medium`}
              >
                {header.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {displayRows.map((row) => {
            const barWidthPct =
              axis.max > 0 ? Math.min(100, (row.barValue / axis.max) * 100) : 0;
            return (
              <tr key={row.key} className="hover:bg-tile/60">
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
                          backgroundColor: row.barColor,
                        }}
                      />
                    </div>
                    <span className="tabular-nums w-16 shrink-0 text-right text-xs font-semibold text-foreground">
                      {row.barValueLabel}
                    </span>
                  </div>
                </td>
                {row.trailingCells.map((cell, idx) => (
                  <td
                    key={idx}
                    className={`tabular-nums py-3 pl-3 text-right text-xs ${
                      cell.strong
                        ? 'font-semibold text-foreground'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {cell.text}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
