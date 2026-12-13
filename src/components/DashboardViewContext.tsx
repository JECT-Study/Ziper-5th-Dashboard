'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  buildDashboardQueryString,
  parseDashboardViewFromSearchParams,
  type DashboardFilters,
  type DashboardTab,
  type DashboardViewState,
  type FunnelBasis,
  type KpiId,
  type PeriodPreset,
  type RevisitDaysPreset,
  type SeriesBucket,
} from '@/lib/filter-params';

interface DashboardViewContextValue {
  filters: DashboardFilters;
  view: DashboardViewState;
  isFetchingFilters: boolean;
  setTab: (tab: DashboardTab) => void;
  setSelectedKpi: (kpi: KpiId) => void;
  setBucket: (bucket: SeriesBucket) => void;
  setFunnelBasis: (basis: FunnelBasis) => void;
  setPeriod: (period: PeriodPreset) => void;
  setRevisitDays: (days: RevisitDaysPreset) => void;
  toggleExcludeTest: () => void;
}

const DashboardViewContext = createContext<DashboardViewContextValue | null>(null);

interface DashboardViewProviderProps {
  filters: DashboardFilters;
  initialView: DashboardViewState;
  children: ReactNode;
}

/**
 * UI 전용 상태(tab, selectedKpi, bucket, funnelBasis)는 window.history.replaceState로
 * 클라이언트에서만 즉시 전환해 RSC 서버 왕복과 화면 깜빡임을 제거한다 (ADR 0003).
 * 전역 캐시 키 필터 3종(period, revisitDays, excludeTest)만 router.replace로 서버에 요청한다.
 */
export function DashboardViewProvider({
  filters,
  initialView,
  children,
}: DashboardViewProviderProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isFetchingFilters, startTransition] = useTransition();

  const searchKey = searchParams.toString();
  const urlView = useMemo(
    () =>
      searchKey.length > 0
        ? parseDashboardViewFromSearchParams(new URLSearchParams(searchKey))
        : initialView,
    [searchKey, initialView],
  );

  // replaceState 직후 useSearchParams transition이 완료되기 전까지 0ms 동기 반영
  const [optimistic, setOptimistic] = useState<{
    baseSearchKey: string;
    view: DashboardViewState;
  } | null>(null);

  const view =
    optimistic && optimistic.baseSearchKey === searchKey ? optimistic.view : urlView;

  const updateClientView = useCallback(
    (next: DashboardViewState) => {
      if (
        next.tab === view.tab &&
        next.selectedKpi === view.selectedKpi &&
        next.bucket === view.bucket &&
        next.funnelBasis === view.funnelBasis
      ) {
        return;
      }
      setOptimistic({ baseSearchKey: searchKey, view: next });
      const href = buildDashboardQueryString(filters, next);
      window.history.replaceState(null, '', href);
    },
    [filters, searchKey, view],
  );

  const navigateWithFilters = useCallback(
    (nextFilters: DashboardFilters) => {
      const href = buildDashboardQueryString(nextFilters, view);
      startTransition(() => {
        router.replace(href, { scroll: false });
      });
    },
    [router, view],
  );

  const setTab = useCallback(
    (tab: DashboardTab) => updateClientView({ ...view, tab }),
    [updateClientView, view],
  );

  const setSelectedKpi = useCallback(
    (selectedKpi: KpiId) => updateClientView({ ...view, selectedKpi }),
    [updateClientView, view],
  );

  const setBucket = useCallback(
    (bucket: SeriesBucket) => updateClientView({ ...view, bucket }),
    [updateClientView, view],
  );

  const setFunnelBasis = useCallback(
    (funnelBasis: FunnelBasis) => updateClientView({ ...view, funnelBasis }),
    [updateClientView, view],
  );

  const setPeriod = useCallback(
    (period: PeriodPreset) => {
      if (period === filters.period) return;
      navigateWithFilters({ ...filters, period });
    },
    [filters, navigateWithFilters],
  );

  const setRevisitDays = useCallback(
    (revisitDays: RevisitDaysPreset) => {
      if (view.tab !== 'overview' || revisitDays === filters.revisitDays) return;
      navigateWithFilters({ ...filters, revisitDays });
    },
    [filters, navigateWithFilters, view.tab],
  );

  const toggleExcludeTest = useCallback(() => {
    navigateWithFilters({ ...filters, excludeTest: !filters.excludeTest });
  }, [filters, navigateWithFilters]);

  const value = useMemo<DashboardViewContextValue>(
    () => ({
      filters,
      view,
      isFetchingFilters,
      setTab,
      setSelectedKpi,
      setBucket,
      setFunnelBasis,
      setPeriod,
      setRevisitDays,
      toggleExcludeTest,
    }),
    [
      filters,
      view,
      isFetchingFilters,
      setTab,
      setSelectedKpi,
      setBucket,
      setFunnelBasis,
      setPeriod,
      setRevisitDays,
      toggleExcludeTest,
    ],
  );

  return <DashboardViewContext.Provider value={value}>{children}</DashboardViewContext.Provider>;
}

export function useDashboardView(): DashboardViewContextValue {
  const ctx = useContext(DashboardViewContext);
  if (!ctx) {
    throw new Error('useDashboardView must be used within DashboardViewProvider');
  }
  return ctx;
}
