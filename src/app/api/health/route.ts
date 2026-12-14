import { connection, NextResponse } from 'next/server';
import { getAnalyticsHealth } from '@/lib/analytics';

export const maxDuration = 15;

const HEALTH_TIMEOUT_MS = 8_000;

const HEALTH_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
} as const;

export async function GET() {
  await connection();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const health = await Promise.race([
      getAnalyticsHealth(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('HEALTH_TIMEOUT')), HEALTH_TIMEOUT_MS);
      }),
    ]);
    return NextResponse.json(health, {
      status: health.status === 'ok' ? 200 : 503,
      headers: HEALTH_HEADERS,
    });
  } catch (err) {
    const safeName = err instanceof Error ? err.message : 'UnknownError';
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
  } finally {
    if (timer) clearTimeout(timer);
  }
}
