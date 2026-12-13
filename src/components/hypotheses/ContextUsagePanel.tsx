'use client';

import type { ContextUsageData } from '@/lib/analytics/types';
import { formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface ContextUsagePanelProps {
  data: ContextUsageData;
}

function UsageBarRow({
  label,
  ratePct,
  countText,
}: {
  label: string;
  ratePct: number | null;
  countText: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums font-semibold text-foreground">
          {formatPct(ratePct)} · {countText}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${ratePct ?? 0}%` }}
        />
      </div>
    </div>
  );
}

export function ContextUsagePanel({ data }: ContextUsagePanelProps) {
  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-foreground">
              메모·태그·보드는 얼마나 쓰나요?
            </h2>
            <InfoTooltip
              label="메모·태그·보드는 얼마나 쓰나요?"
              content="상품 기준은 선택 기간에 저장한 상품, 사용자 기준은 같은 기간에 상품을 저장한 고유 사용자입니다."
            />
          </div>
          {data.savedUserCount > 0 ? (
            <p className="tabular-nums text-xs text-muted-foreground">
              선택 기간 기준: 저장한 사람 {formatCount(data.savedUserCount)}명 · 저장 상품{' '}
              {formatCount(data.savedCardCount)}개
            </p>
          ) : null}
        </div>

        {/* Q2 / vAUb3 Empty State */}
        {data.savedUserCount === 0 ? (
          <EmptyState message="선택 기간에 상품을 저장한 사람이 없습니다" />
        ) : (
          <div className="space-y-4">
            {/* 1. 한 줄 메모 */}
            <div className="space-y-2.5 rounded-xl border border-border bg-tile p-4">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-foreground">한 줄 메모</h3>
                <InfoTooltip
                  label="한 줄 메모"
                  content="메모를 남긴 상품 수를 선택 기간 전체 저장 상품 수로 나눕니다."
                />
              </div>
              <UsageBarRow
                label="메모를 남긴 상품"
                ratePct={data.memo.cardRatePct}
                countText={`${formatCount(data.memo.cardCount)}개`}
              />
            </div>

            {/* 2. 커스텀 태그 */}
            <div className="space-y-2.5 rounded-xl border border-border bg-tile p-4">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-foreground">커스텀 태그</h3>
                <InfoTooltip
                  label="커스텀 태그"
                  content="선택 기간에 상품을 저장한 사람 중 커스텀 태그를 보유한 사람의 비율(과거 생성 포함)과, 그 기간 저장 상품 중 커스텀 태그가 연결된 상품의 비율입니다."
                />
              </div>
              <UsageBarRow
                label="태그를 만든 사용자"
                ratePct={data.customTag.userRatePct}
                countText={`${formatCount(data.customTag.userCount)}명`}
              />
              <UsageBarRow
                label="커스텀 태그가 연결된 상품"
                ratePct={data.customTag.cardRatePct}
                countText={`${formatCount(data.customTag.cardCount)}개`}
              />
            </div>

            {/* 3. 다중 보드 */}
            <div className="space-y-2.5 rounded-xl border border-border bg-tile p-4">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-foreground">다중 보드</h3>
                <InfoTooltip
                  label="다중 보드"
                  content="선택 기간에 저장한 사람 중 기본 보드 포함 활성 보드가 2개 이상인 사람과, 그 기간 저장 상품 중 활성 보드 2개 이상에 연결된 상품의 비율을 따로 계산합니다."
                />
              </div>
              <UsageBarRow
                label="직접 만든 활성 보드가 있는 사용자"
                ratePct={data.multiBoard.userRatePct}
                countText={`${formatCount(data.multiBoard.userCount)}명`}
              />
              <UsageBarRow
                label="보드 2개 이상에 연결된 상품"
                ratePct={data.multiBoard.cardRatePct}
                countText={`${formatCount(data.multiBoard.cardCount)}개`}
              />
            </div>
          </div>
        )}
      </div>

      {data.savedUserCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          다중 보드 사용자는 기본 보드를 포함해 활성 보드가 2개 이상인 사람입니다.
        </p>
      ) : null}
    </section>
  );
}
