'use client';

import type { ReactNode } from 'react';
import {
  PERIOD_LABELS,
  PERIOD_PRESETS,
  REVISIT_DAYS_PRESETS,
  type DashboardTab,
} from '@/lib/filter-params';
import type { FreshnessMeta } from '@/lib/analytics/types';
import { useDashboardView } from '@/components/DashboardViewContext';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { CoreHypothesisBanner } from '@/components/shell/CoreHypothesisBanner';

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

interface DashboardShellProps {
  freshness: FreshnessMeta;
  children: ReactNode;
}

export function DashboardShell({ freshness, children }: DashboardShellProps) {
  const {
    filters,
    view,
    isFetchingFilters,
    setTab,
    setPeriod,
    setRevisitDays,
    toggleExcludeTest,
  } = useDashboardView();

  const isRevisitFilterEnabled = view.tab === 'overview';
  const activeTabMeta = TAB_META[view.tab];

  return (
    <>
      {/* Halo Toolbar: Tabs + Global Filters */}
      <div className="bg-background">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6 py-4 lg:px-8">
          {/* WAI-ARIA Tablist (D6) */}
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
                  onClick={() => setTab(tabKey)}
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
                      setTab(nextKey);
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

          {/* Global Filters (3 BFF Cache-Key Controls) */}
          <div className="flex flex-wrap items-center gap-4">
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
                      onClick={() => setPeriod(preset)}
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
                      onClick={() => setRevisitDays(days)}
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

            <button
              type="button"
              role="switch"
              aria-checked={filters.excludeTest}
              onClick={toggleExcludeTest}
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

      {/* Core Hypothesis Banner (localized modal state) */}
      <CoreHypothesisBanner />

      {/* Main Body */}
      <main
        className={`mx-auto max-w-[1440px] space-y-6 px-6 pt-7 pb-10 transition-opacity lg:px-8 ${
          isFetchingFilters ? 'opacity-70' : 'opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-[30px] leading-tight font-semibold tracking-tight text-foreground">
              {activeTabMeta.heading}
            </h1>
            <p className="text-sm text-muted-foreground">{activeTabMeta.description}</p>
          </div>

          <div className="flex flex-col items-end gap-0.5 text-right">
            <p className="tabular-nums text-xl font-bold tracking-tight text-foreground">
              {freshness.dateRangeLabel}
            </p>
            <p className="text-[11px] text-subtle">KST · ISO 주간(월–일)</p>
          </div>
        </div>

        <div
          role="tabpanel"
          id={`dashboard-tabpanel-${view.tab}`}
          aria-labelledby={`dashboard-tab-${view.tab}`}
        >
          {children}
        </div>
      </main>
    </>
  );
}
