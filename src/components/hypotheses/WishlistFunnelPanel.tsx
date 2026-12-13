'use client';

import { Info } from 'lucide-react';
import type { WishlistFunnelData } from '@/lib/analytics/types';
import { PERIOD_FULL_LABELS, type FunnelBasis, type PeriodPreset } from '@/lib/filters';
import { formatCount, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface WishlistFunnelPanelProps {
  data: WishlistFunnelData;
  basis: FunnelBasis;
  period: PeriodPreset;
  onSelectBasis: (basis: FunnelBasis) => void;
}

const STEP_COLORS = [
  'var(--ziper-halo-series-save)',
  'var(--primary)',
  'var(--ziper-halo-series-click)',
  'var(--ziper-halo-series-organize)',
] as const;

export function WishlistFunnelPanel({
  data,
  basis,
  period,
  onSelectBasis,
}: WishlistFunnelPanelProps) {
  const isCard = basis === 'card';
  const totalBase = isCard ? data.cardTotalBase : data.userTotalBase;
  const steps = isCard ? data.cardSteps : data.userSteps;
  const unit = isCard ? '개' : '명';
  const periodLabel = PERIOD_FULL_LABELS[period];

  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-semibold text-foreground">
                {isCard
                  ? '상품을 저장한 뒤 어떤 행동을 하나요?'
                  : '상품을 저장한 사람은 그다음에 무엇을 하나요?'}
              </h2>
              <InfoTooltip
                label="위시리스트 전환 퍼널"
                content={
                  isCard
                    ? '선택 기간에 저장한 전체 상품이 분모입니다. 재조회·원본 이동·구매 완료에 해당하는 상품을 단계마다 한 번씩 셉니다.'
                    : '선택 기간에 상품을 저장한 고유 사용자가 분모입니다. 재조회·원본 이동·구매 완료에 해당하는 사람을 단계마다 한 번씩 셉니다.'
                }
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {isCard
                ? `${periodLabel}에 저장한 상품 기준`
                : `${periodLabel}에 상품을 저장한 고유 사용자 기준`}
            </p>
          </div>

          <div
            role="group"
            aria-label="퍼널 집계 기준"
            className="inline-flex items-center gap-0.5 rounded-xl bg-muted p-1"
          >
            {(
              [
                ['card', '상품별'],
                ['user', '사람별'],
              ] as const
            ).map(([key, label]) => {
              const selected = basis === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectBasis(key)}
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

        {totalBase === 0 ? (
          <EmptyState
            message={
              isCard
                ? '선택 기간에 저장된 상품이 없어 전환 퍼널을 계산할 수 없습니다.'
                : '선택 기간에 상품을 저장한 사용자가 없어 전환 퍼널을 계산할 수 없습니다.'
            }
          />
        ) : (
          <div className="space-y-3.5 pt-1">
            {steps.map((step, idx) => {
              const width = step.conversionPct ?? 0;
              return (
                <div key={step.stepNumber} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">{step.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {formatCount(step.count)}
                        {unit}
                      </span>{' '}
                      · {step.conversionPct === 100 ? '100%' : formatPct(step.conversionPct)}
                    </span>
                  </div>
                  <div className="h-3.5 w-full overflow-hidden rounded-md bg-muted">
                    <div
                      className="h-full rounded-md transition-all"
                      style={{
                        width: `${Math.max(width > 0 ? 2 : 0, width)}%`,
                        backgroundColor: STEP_COLORS[idx] ?? 'var(--primary)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-info-border bg-info px-3.5 py-2.5 text-xs text-info-foreground">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          모든 단계의 비율은 전체 저장 {isCard ? '상품' : '사용자'}을 기준으로 계산합니다. 구매
          완료 시각은 기록하지 않아 일별 추이를 제공하지 않습니다.
        </span>
      </div>
    </section>
  );
}
