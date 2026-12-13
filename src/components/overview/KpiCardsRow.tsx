'use client';

import type { DashboardPayload } from '@/lib/analytics/types';
import type { DashboardFilters, KpiId } from '@/lib/filter-params';
import { formatCount, formatDecimal, formatPct } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface KpiCardsRowProps {
  filters: DashboardFilters;
  kpi01: DashboardPayload['kpi01'];
  kpi02: DashboardPayload['kpi02'];
  kpi03: DashboardPayload['kpi03'];
  kpi04: DashboardPayload['kpi04'];
  kpi05: DashboardPayload['kpi05'];
  selectedKpi: KpiId;
  onSelectKpi: (kpi: KpiId) => void;
}

interface KpiCardDescriptor {
  id: KpiId;
  label: string;
  tooltip: string;
  valueText: string;
  unit: string;
  subtitle: string;
  subtitleTone: 'success' | 'muted';
  sparkline: readonly number[];
}

function MiniBarSparkline({
  values,
  selected,
}: {
  values: readonly number[];
  selected: boolean;
}) {
  const bars = values.length > 0 ? values : [0, 0, 0, 0, 0];
  const max = Math.max(1, ...bars);

  return (
    <div className="flex h-9 w-full items-end gap-1 pt-1" aria-hidden="true">
      {bars.map((val, idx) => {
        const heightPct = val <= 0 ? 10 : Math.max(18, Math.round((val / max) * 100));
        const isLast = idx === bars.length - 1;
        return (
          <span
            key={idx}
            style={{ height: `${heightPct}%` }}
            className={`flex-1 rounded-t-[3px] transition-colors ${
              isLast
                ? selected
                  ? 'bg-primary'
                  : 'bg-primary/65'
                : selected
                  ? 'bg-primary/30'
                  : 'bg-secondary'
            }`}
          />
        );
      })}
    </div>
  );
}

export function KpiCardsRow({
  filters,
  kpi01,
  kpi02,
  kpi03,
  kpi04,
  kpi05,
  selectedKpi,
  onSelectKpi,
}: KpiCardsRowProps) {

  const cards: KpiCardDescriptor[] = [
    {
      id: 'KPI-01',
      label: '활성 누적 가입자',
      tooltip:
        '집계 시점에 활성인 가입자만 셉니다. 신규 가입은 직전 같은 길이의 기간과 비교합니다. 막대는 현재 활성 가입자를 가입 시점별로 누적한 값입니다.',
      valueText: formatCount(kpi01.snapshot.activeCount),
      unit: '명',
      subtitle:
        kpi01.newPeriod.deltaPct === null
          ? `전체 누적 ${formatCount(kpi01.snapshot.totalCount)}명 · 비교 기간 없음`
          : `신규 ${formatCount(kpi01.newPeriod.currentCount)}명 · ${kpi01.newPeriod.deltaPct >= 0 ? '+' : ''}${kpi01.newPeriod.deltaPct.toFixed(1)}%`,
      subtitleTone:
        kpi01.newPeriod.deltaPct !== null && kpi01.newPeriod.deltaPct >= 0 ? 'success' : 'muted',
      sparkline: kpi01.weeklySeries.slice(-5).map((p) => p.activeCumulativeProxy),
    },
    {
      id: 'KPI-02',
      label: '저장자 1인당 주간 저장',
      tooltip:
        '가장 최근에 끝난 KST 주간(월~일)의 저장 건수를 같은 주에 한 번이라도 저장한 사람 수로 나눕니다. 휴지통에 있는 상품도 포함합니다.',
      valueText: formatDecimal(kpi02.latestCompletedWeek.avgPerSaver, 1),
      unit: '건',
      subtitle: `지난 주 ${formatCount(kpi02.latestCompletedWeek.totalSavedCards)}건 · ${formatCount(kpi02.latestCompletedWeek.activeSavers)}명`,
      subtitleTone: 'muted',
      sparkline: [...kpi02.weeklyRows]
        .reverse()
        .slice(-5)
        .map((r) => r.avgPerSaver ?? 0),
    },
    {
      id: 'KPI-03',
      label: '저장 후 7일+ 활성 재방문율',
      tooltip:
        '첫 저장 후 7일이 지난 사람 중 그 뒤에 저장·상세 조회·원본 이동·정리 같은 행동을 한 사람의 비율입니다. 앱만 연 경우는 뺍니다.',
      valueText:
        kpi03.summary.returnRatePct === null ? '—' : kpi03.summary.returnRatePct.toFixed(1),
      unit: kpi03.summary.returnRatePct === null ? '' : '%',
      subtitle:
        kpi03.summary.matureUserCount === 0
          ? '7일 경과 모수 없음'
          : `성숙 ${formatCount(kpi03.summary.matureUserCount)}명 중 ${formatCount(kpi03.summary.returnedUserCount)}명`,
      subtitleTone: 'muted',
      sparkline: kpi03.firstSaveWeeks
        .filter((w) => w.isMatured)
        .slice(-5)
        .map((w) => w.returnRatePct ?? 0),
    },
    {
      id: 'KPI-04',
      label: `저장 ${filters.revisitDays}일 후 상품 재조회율`,
      tooltip: `저장한 지 ${filters.revisitDays}일이 지난 상품과 그 상품을 저장한 사람이 기준입니다. ${filters.revisitDays}일이 지난 뒤 상세 화면을 다시 열었는지 상품·사용자별로 한 번씩 셉니다.`,
      valueText:
        kpi04.rate.cardRatePct === null ? '—' : kpi04.rate.cardRatePct.toFixed(1),
      unit: kpi04.rate.cardRatePct === null ? '' : '%',
      subtitle:
        kpi04.rate.matureCardCount === 0
          ? `${filters.revisitDays}일 경과 모수 없음`
          : `사용자 ${formatPct(kpi04.rate.userRatePct)} · 이벤트 ${formatCount(kpi04.totalEvents)}건`,
      subtitleTone: 'muted',
      sparkline: kpi04.weeklyEvents.slice(-5).map((e) => e.eventCount),
    },
    {
      id: 'KPI-05',
      label: '원본 쇼핑몰 이동률',
      tooltip:
        '원본 쇼핑몰을 한 번이라도 연 상품 수를 전체 저장 상품 수로 나눕니다. 사용자 기준은 이동한 사람 수를 저장한 사람 수로 나눕니다.',
      valueText:
        kpi05.rate.cardCtrPct === null ? '—' : kpi05.rate.cardCtrPct.toFixed(1),
      unit: kpi05.rate.cardCtrPct === null ? '' : '%',
      subtitle:
        kpi05.rate.savedCardCount === 0
          ? '저장 상품 없음'
          : `사용자 ${formatPct(kpi05.rate.userConversionPct)} · 중앙값 ${kpi05.firstLatency.formattedLabel ?? '—'}`,
      subtitleTone: 'muted',
      sparkline: [...kpi05.weeklyRows]
        .reverse()
        .slice(-5)
        .map((r) => r.eventCount),
    },
  ];

  return (
    <section aria-label="핵심 지표 5종" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => {
        const isSelected = selectedKpi === card.id;
        return (
          <article
            key={card.id}
            className={`relative flex flex-col justify-between gap-2.5 rounded-xl p-5 text-left transition-all ${
              isSelected
                ? 'border-2 border-primary bg-tile shadow-xs'
                : 'border border-border bg-card hover:border-primary/40 hover:bg-tile/50'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectKpi(card.id)}
                className="text-left text-[13px] font-bold text-muted-foreground after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary"
              >
                {card.label}
              </button>
              <span className="relative z-10 inline-flex items-center">
                <InfoTooltip label={card.label} content={card.tooltip} align="left" />
              </span>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="tabular-nums text-[30px] leading-none font-semibold tracking-tight text-foreground">
                {card.valueText}
              </span>
              {card.unit ? (
                <span className="text-[13px] font-medium text-muted-foreground">{card.unit}</span>
              ) : null}
            </div>

            <p
              className={`tabular-nums text-xs font-medium ${
                card.subtitleTone === 'success'
                  ? 'text-success-foreground'
                  : 'text-muted-foreground'
              }`}
            >
              {card.subtitle}
            </p>

            <MiniBarSparkline values={card.sparkline} selected={isSelected} />
          </article>
        );
      })}
    </section>
  );
}
