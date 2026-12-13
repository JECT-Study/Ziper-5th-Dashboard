'use client';

import { useState, useTransition } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Info } from 'lucide-react';
import {
  buildDashboardQueryString,
  PERIOD_LABELS,
  PERIOD_PRESETS,
  REVISIT_DAYS_PRESETS,
  type DashboardFilters,
  type DashboardTab,
  type DashboardViewState,
  type FunnelBasis,
  type KpiId,
  type PeriodPreset,
  type RevisitDaysPreset,
  type SeriesBucket,
} from '@/lib/filters';
import type { DashboardPayload } from '@/lib/analytics/types';
import { getLatestRelease } from '@/data/releases';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { CoreHypothesisModal } from '@/components/shell/CoreHypothesisModal';
import { ReleaseHistoryModal } from '@/components/shell/ReleaseHistoryModal';

interface DashboardShellProps {
  payload: DashboardPayload;
  view: DashboardViewState;
  renderTabContent?: (controls: DashboardInteractiveControls) => React.ReactNode;
}

export interface DashboardInteractiveControls {
  payload: DashboardPayload;
  view: DashboardViewState;
  onSelectTab: (tab: DashboardTab) => void;
  onSelectKpi: (kpi: KpiId) => void;
  onSelectBucket: (bucket: SeriesBucket) => void;
  onSelectFunnelBasis: (basis: FunnelBasis) => void;
}

const TAB_META: Record<
  DashboardTab,
  { navLabel: string; heading: string; description: string }
> = {
  overview: {
    navLabel: '개요',
    heading: '핵심 현황',
    description: '가입자가 얼마나 늘었는지, 상품을 얼마나 자주 저장하고 다시 찾아오는지 봅니다.',
  },
  retention: {
    navLabel: '지속 활용',
    heading: '지속 활용',
    description: '첫 저장 후 7일이 지난 사용자가 다시 돌아와 어떤 행동을 하는지 봅니다.',
  },
  hypotheses: {
    navLabel: '가설 검증',
    heading: '통합 위시리스트 가설 검증',
    description: '여러 쇼핑몰 상품을 한곳에 모아 확인하고 실제 쇼핑 행동으로 이어지는지 봅니다.',
  },
};

export function DashboardShell({ payload, view, renderTabContent }: DashboardShellProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [openDialog, setOpenDialog] = useState<'hypothesis' | 'release' | null>(null);

  const filters = payload.filters;
  const latestRelease = getLatestRelease();
  const isRevisitFilterEnabled = view.tab === 'overview';
  const activeTabMeta = TAB_META[view.tab];

  const navigateWith = (nextFilters: DashboardFilters, nextView: DashboardViewState) => {
    const href = buildDashboardQueryString(nextFilters, nextView);
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  };

  const handleSelectTab = (tab: DashboardTab) => {
    if (tab === view.tab) return;
    navigateWith(filters, { ...view, tab });
  };

  const handleSelectPeriod = (period: PeriodPreset) => {
    if (period === filters.period) return;
    navigateWith({ ...filters, period }, view);
  };

  const handleSelectRevisitDays = (revisitDays: RevisitDaysPreset) => {
    if (!isRevisitFilterEnabled || revisitDays === filters.revisitDays) return;
    navigateWith({ ...filters, revisitDays }, view);
  };

  const handleToggleExcludeTest = () => {
    navigateWith({ ...filters, excludeTest: !filters.excludeTest }, view);
  };

  const handleSelectKpi = (selectedKpi: KpiId) => {
    if (selectedKpi === view.selectedKpi) return;
    navigateWith(filters, { ...view, selectedKpi });
  };

  const handleSelectBucket = (bucket: SeriesBucket) => {
    if (bucket === view.bucket) return;
    navigateWith(filters, { ...view, bucket });
  };

  const handleSelectFunnelBasis = (funnelBasis: FunnelBasis) => {
    if (funnelBasis === view.funnelBasis) return;
    navigateWith(filters, { ...view, funnelBasis });
  };

  const controls: DashboardInteractiveControls = {
    payload,
    view,
    onSelectTab: handleSelectTab,
    onSelectKpi: handleSelectKpi,
    onSelectBucket: handleSelectBucket,
    onSelectFunnelBasis: handleSelectFunnelBasis,
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Control Bar */}
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <Image
              src="/app_icon_140.png"
              alt="Ziper 로고"
              width={36}
              height={36}
              className="rounded-lg"
              preload
            />
            <span className="text-base font-semibold tracking-tight text-foreground">
              Ziper 대시보드
            </span>
            {payload.freshness.dataSource === 'mock' ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Mock 프리뷰
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="릴리스 이력 보기"
              onClick={() => setOpenDialog('release')}
              className="tabular-nums inline-flex items-center rounded-full border border-input bg-muted px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {latestRelease
                ? `${latestRelease.version} · ${latestRelease.releaseMonth}`
                : 'v0.1.0'}
            </button>

            <span className="tabular-nums inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              {payload.freshness.generatedAtKst} 갱신
            </span>
          </div>
        </div>
      </header>

      {/* Halo Toolbar: Tabs + Global Filters */}
      <div className="bg-background">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6 py-4 lg:px-8">
          {/* 3-Tab Switcher (D6: WAI-ARIA tablist + arrow/Home/End navigation) */}
          <div
            role="tablist"
            aria-label="대시보드 탭"
            className="inline-flex items-center gap-1 rounded-xl bg-muted p-1"
          >
            {(['overview', 'retention', 'hypotheses'] as const).map((tabKey, idx, list) => {
              const selected = view.tab === tabKey;
              return (
                <button
                  key={tabKey}
                  id={`dashboard-tab-${tabKey}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`dashboard-tabpanel-${tabKey}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => handleSelectTab(tabKey)}
                  onKeyDown={(event) => {
                    let nextIndex: number | null = null;
                    if (event.key === 'ArrowRight') nextIndex = (idx + 1) % list.length;
                    else if (event.key === 'ArrowLeft')
                      nextIndex = (idx - 1 + list.length) % list.length;
                    else if (event.key === 'Home') nextIndex = 0;
                    else if (event.key === 'End') nextIndex = list.length - 1;
                    if (nextIndex !== null) {
                      event.preventDefault();
                      const nextKey = list[nextIndex];
                      handleSelectTab(nextKey);
                      document.getElementById(`dashboard-tab-${nextKey}`)?.focus();
                    }
                  }}
                  className={`rounded-lg px-3.5 py-2 text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    selected
                      ? 'bg-card font-semibold text-foreground shadow-xs'
                      : 'font-normal text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {TAB_META[tabKey].navLabel}
                </button>
              );
            })}
          </div>

          {/* Global Filters */}
          <div className="flex flex-wrap items-center gap-4">
            {/* Period Preset */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">기간</span>
              <div
                role="group"
                aria-label="조회 기간"
                className="inline-flex items-center gap-0.5 rounded-xl bg-muted p-1"
              >
                {PERIOD_PRESETS.map((preset) => {
                  const selected = filters.period === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectPeriod(preset)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        selected
                          ? 'bg-card font-semibold text-foreground shadow-xs'
                          : 'font-normal text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {PERIOD_LABELS[preset]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Revisit Days Filter (NAV-03: disabled + tooltip on non-overview tabs) */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                재조회 경과일
                {!isRevisitFilterEnabled ? (
                  <InfoTooltip
                    label="재조회 경과일 적용 범위"
                    content="개요 탭의 상품 재조회 지표(KPI-04)에만 적용됩니다. 개요 탭으로 이동하면 변경할 수 있습니다."
                    align="right"
                  />
                ) : null}
              </span>
              <div
                role="group"
                aria-label="재조회 경과일"
                aria-disabled={!isRevisitFilterEnabled}
                className={`inline-flex items-center gap-0.5 rounded-xl bg-muted p-1 ${
                  !isRevisitFilterEnabled ? 'opacity-50' : ''
                }`}
              >
                {REVISIT_DAYS_PRESETS.map((days) => {
                  const selected = filters.revisitDays === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      disabled={!isRevisitFilterEnabled}
                      aria-pressed={selected}
                      onClick={() => handleSelectRevisitDays(days)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        selected
                          ? 'bg-card font-semibold text-foreground shadow-xs'
                          : 'font-normal text-muted-foreground hover:text-foreground'
                      } disabled:cursor-not-allowed disabled:hover:text-muted-foreground`}
                    >
                      {days}일
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Exclude Test Accounts Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={filters.excludeTest}
              onClick={handleToggleExcludeTest}
              className="inline-flex items-center gap-2 rounded-lg py-1 text-[13px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  filters.excludeTest ? 'bg-primary' : 'bg-input'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    filters.excludeTest ? 'translate-x-4.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>내부·테스트 계정 제외</span>
            </button>
          </div>
        </div>
      </div>

      {/* Core Hypothesis Banner (single focus stop, inner CTA delegated) */}
      <div className="mx-auto max-w-[1440px] px-6 lg:px-8">
        <button
          type="button"
          onClick={() => setOpenDialog('hypothesis')}
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-info-border bg-info px-5 py-3 text-left transition-colors hover:bg-primary-soft/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-info-foreground">
              <Info className="h-4 w-4" aria-hidden="true" />
              핵심 가설
            </span>
            <span className="text-sm text-foreground">
              여러 쇼핑몰에서 눈여겨본 상품을 집어에 모아 두고 다시 보거나 실제로 구매할까요?
            </span>
          </span>
          <span
            aria-hidden="true"
            className="inline-flex items-center rounded-lg bg-card px-3 py-1.5 text-xs font-semibold text-info-foreground shadow-2xs"
          >
            선정 이유 보기
          </span>
        </button>
      </div>

      {/* Main Body */}
      <main
        className={`mx-auto max-w-[1440px] space-y-6 px-6 pt-7 pb-10 transition-opacity lg:px-8 ${
          isPending ? 'opacity-70' : 'opacity-100'
        }`}
      >
        {/* Tab Title Row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-[30px] leading-tight font-semibold tracking-tight text-foreground">
              {activeTabMeta.heading}
            </h1>
            <p className="text-sm text-muted-foreground">{activeTabMeta.description}</p>
          </div>

          <div className="flex flex-col items-end gap-0.5 text-right">
            <p className="tabular-nums text-xl font-bold tracking-tight text-foreground">
              {payload.freshness.dateRangeLabel}
            </p>
            <p className="text-[11px] text-subtle">KST · ISO 주간(월–일)</p>
          </div>
        </div>

        {/* Active Tab Slot */}
        <div
          role="tabpanel"
          id={`dashboard-tabpanel-${view.tab}`}
          aria-labelledby={`dashboard-tab-${view.tab}`}
        >
          {renderTabContent ? (
            renderTabContent(controls)
          ) : (
            <section className="rounded-xl border border-border bg-tile p-6 text-sm text-muted-foreground">
              현재 탭({activeTabMeta.navLabel}) 콘텐츠가 다음 슬라이스에서 연결됩니다.
            </section>
          )}
        </div>
      </main>

      {/* Common Modals */}
      <CoreHypothesisModal
        open={openDialog === 'hypothesis'}
        onClose={() => setOpenDialog(null)}
      />
      <ReleaseHistoryModal
        open={openDialog === 'release'}
        onClose={() => setOpenDialog(null)}
      />
    </div>
  );
}
