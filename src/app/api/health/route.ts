import { connection, NextResponse } from 'next/server';
import { getAnalyticsHealth } from '@/lib/analytics';

const HEALTH_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
} as const;

export async function GET() {
  await connection();

  try {
    const health = await getAnalyticsHealth();
    return NextResponse.json(health, {
      status: health.status === 'ok' ? 200 : 503,
      headers: HEALTH_HEADERS,
    });
  } catch (err) {
    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.error(`[api/health] failed (${safeName})`);
    return NextResponse.json(
      {
        status: 'error',
        error: 'HEALTH_CHECK_UNAVAILABLE',
      },
      {
        status: 503,
        headers: HEALTH_HEADERS,
      },
    );
  }
}
