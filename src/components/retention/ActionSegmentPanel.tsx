'use client';

import type { ActionSegmentData } from '@/lib/analytics/types';
import { formatCount, formatDecimal, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface ActionSegmentPanelProps {
  data: ActionSegmentData;
}

export function ActionSegmentPanel({ data }: ActionSegmentPanelProps) {
  const { matureUserCount, emptyReason, segments } = data;

  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-foreground">사용자 행동 유형</h2>
            <InfoTooltip
              label="사용자 행동 유형"
              content="첫 저장 후 7일이 지난 사람을 위에서부터 한 유형에만 분류합니다. 비중은 전체 분류 대상 기준이며, 평균 저장은 유형별 1인당 값입니다."
            />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {matureUserCount > 0
              ? `첫 저장 후 7일이 지난 ${formatCount(matureUserCount)}명을 위에서부터 처음 해당하는 유형에 넣습니다.`
              : '첫 저장 후 7일이 지난 성숙 사용자를 우선순위에 따라 한 유형에만 분류합니다.'}
          </p>
        </div>

        {matureUserCount === 0 || segments.length === 0 ? (
          <EmptyState
            title="행동 유형 분류 대상 없음"
            message={
              emptyReason ??
              '선택 기간에 첫 저장 후 7일이 지난 성숙 사용자가 아직 없어 유형을 분류할 수 없습니다.'
            }
          />
        ) : (
          <>
            {/* 100% Segment Distribution Bar */}
            <div className="flex h-9 w-full overflow-hidden rounded-lg bg-muted">
              {segments.map((seg) => {
                const width = seg.sharePct ?? 0;
                if (width <= 0) return null;
                const isLightFill = seg.segment === 'ONE_OFF';
                return (
                  <div
                    key={seg.segment}
                    title={`${seg.label}: ${formatCount(seg.userCount)}명 (${formatPct(seg.sharePct)})`}
                    style={{ width: `${width}%`, backgroundColor: seg.colorVar }}
                    className={`flex items-center justify-center overflow-hidden px-1 text-[11px] font-semibold ${
                      isLightFill ? 'text-foreground' : 'text-white'
                    }`}
                  >
                    {width >= 10 ? formatPct(seg.sharePct) : null}
                  </div>
                );
              })}
            </div>

            {/* Priority-Ordered Segment Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-border pb-2 text-xs font-medium text-muted-foreground">
                <span>유형 · 판정 기준</span>
                <span>1인당 평균 저장</span>
              </div>

              <ul className="divide-y divide-border/70">
                {segments.map((seg, idx) => (
                  <li
                    key={seg.segment}
                    className="flex items-start justify-between gap-4 py-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs"
                          style={{ backgroundColor: seg.colorVar }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-medium text-subtle">{idx + 1}.</span>
                        <span className="text-sm font-semibold text-foreground">{seg.label}</span>
                        <span className="tabular-nums text-xs font-medium text-muted-foreground">
                          {formatCount(seg.userCount)}명 · {formatPct(seg.sharePct)}
                        </span>
                      </div>
                      <p className="pl-4.5 text-xs leading-relaxed text-muted-foreground">
                        {seg.ruleDescription}
                      </p>
                    </div>

                    <span className="tabular-nums shrink-0 text-sm font-semibold text-foreground">
                      {seg.avgSavedCards === null ? '—' : `${formatDecimal(seg.avgSavedCards, 1)}건`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        반올림하면 비중을 모두 더해도 100%가 아닐 수 있습니다.
      </p>
    </section>
  );
}
