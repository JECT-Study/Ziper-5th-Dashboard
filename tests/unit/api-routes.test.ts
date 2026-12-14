import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as analytics } from '@/app/api/analytics/route';
import { GET as health } from '@/app/api/health/route';
import { getAnalyticsHealth, getCachedDashboardPayload } from '@/lib/analytics';
import { MockDashboardDataProvider } from '@/lib/analytics/mock-provider';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  connection: async () => {},
}));
vi.mock('@/lib/analytics', () => ({
  getCachedDashboardPayload: vi.fn(),
  getAnalyticsHealth: vi.fn(),
}));

function request(query: string) {
  return new NextRequest('http://localhost/api/analytics?' + query);
}

describe('Read-only API routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('passes exactly the requested three filter values to the cache', async () => {
    const filters = { period: '90d', revisitDays: 3, excludeTest: false } as const;
    const payload = await new MockDashboardDataProvider().getDashboardPayload(filters);
    vi.mocked(getCachedDashboardPayload).mockResolvedValueOnce(payload);
    const response = await analytics(request('period=90d&revisitDays=3&excludeTest=false'));
    expect(getCachedDashboardPayload).toHaveBeenCalledWith('90d', 3, false);
    expect(response.status).toBe(200);
    expect((await response.json()).filters).toEqual(filters);
    expect(response.headers.get('cache-control')).toContain('s-maxage=180');
  });

  it.each([
    'tab=overview',
    'period=365d',
    'revisitDays=1e0',
    'revisitDays=8',
    'excludeTest=0',
    'period=7d&period=365d',
    'revisitDays=1&revisitDays=8',
    'excludeTest=true&excludeTest=invalid',
    'period=30d&period=30d',
  ])(
    'rejects %s before a cache lookup',
    async (query) => {
      const response = await analytics(request(query));
      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(getCachedDashboardPayload).not.toHaveBeenCalled();
    },
  );

  it('does not cache or expose an internal analytics error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getCachedDashboardPayload).mockRejectedValueOnce(new Error('internal detail'));
    const response = await analytics(request(''));
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).not.toContain('internal detail');
    expect(JSON.stringify(log.mock.calls)).not.toContain('internal detail');
  });

  it('responds with an uncached 503 on a failed health check', async () => {
    vi.mocked(getAnalyticsHealth, { partial: true }).mockResolvedValueOnce({ status: 'error' });
    const response = await health();
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
