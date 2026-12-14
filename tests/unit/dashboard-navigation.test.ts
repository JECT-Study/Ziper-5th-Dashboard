import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OverviewTab } from '@/components/overview/OverviewTab';
import { WishlistFunnelPanel } from '@/components/hypotheses/WishlistFunnelPanel';
import { MockDashboardDataProvider } from '@/lib/analytics/mock-provider';
import {
  buildDashboardQueryString,
  DEFAULT_DASHBOARD_FILTERS,
  DEFAULT_DASHBOARD_VIEW,
  parseDashboardQuery,
  parseDashboardViewFromSearchParams,
} from '@/lib/filter-params';

vi.mock('@/components/DashboardViewContext', () => ({
  useDashboardView: () => ({ view: { selectedKpi: 'KPI-03' } }),
}));

describe('Dashboard navigation and presentation', () => {
  const provider = new MockDashboardDataProvider();

  it('round-trips the four view controls without adding them to the cache key', () => {
    const filters = { period: '14d', revisitDays: 3, excludeTest: false } as const;
    const view = {
      tab: 'hypotheses', selectedKpi: 'KPI-04', bucket: 'day', funnelBasis: 'user',
    } as const;
    const params = new URLSearchParams(buildDashboardQueryString(filters, view));
    expect(parseDashboardViewFromSearchParams(params)).toEqual(view);
    expect(parseDashboardQuery(Object.fromEntries(params))).toEqual({ filters, view });
    expect(buildDashboardQueryString(DEFAULT_DASHBOARD_FILTERS, DEFAULT_DASHBOARD_VIEW)).toBe('/');
  });

  it('falls back to the defaults for unsupported URL values', () => {
    const query = parseDashboardQuery({
      tab: 'other', period: '365d', revisitDays: '42', excludeTest: 'off', bucket: 'month',
    });
    expect(query.filters).toEqual({ period: '30d', revisitDays: 7, excludeTest: true });
    expect(query.view).toEqual(DEFAULT_DASHBOARD_VIEW);
  });

  it('shows the retention trend in the KPI-03 detail slot on overview', async () => {
    const payload = await provider.getDashboardPayload(DEFAULT_DASHBOARD_FILTERS);
    const html = renderToStaticMarkup(createElement(OverviewTab, payload));
    expect(html).toContain('최초 저장 주별 재방문율');
    expect(html).not.toContain('가입자 수 추이');
  });

  it('switches both the funnel data and unit when the basis changes', async () => {
    const { hypotheses } = await provider.getDashboardPayload(DEFAULT_DASHBOARD_FILTERS);
    const data = hypotheses.funnel;
    expect(data.cardTotalBase).not.toBe(data.userTotalBase);
    for (const basis of ['card', 'user'] as const) {
      const html = renderToStaticMarkup(createElement(WishlistFunnelPanel, {
        data, basis, period: '30d', onSelectBasis: () => {},
      }));
      const steps = basis === 'card' ? data.cardSteps : data.userSteps;
      for (const step of steps) {
        expect(html).toContain(step.count.toLocaleString('ko-KR') + (basis === 'card' ? '개' : '명'));
      }
    }
  });
});
