import { connection, NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_DASHBOARD_FILTERS,
  PERIOD_PRESETS,
  REVISIT_DAYS_PRESETS,
  type DashboardFilters,
  type PeriodPreset,
  type RevisitDaysPreset,
} from '@/lib/filter-params';
import { getCachedDashboardPayload } from '@/lib/analytics';

const ALLOWED_QUERY_KEYS = new Set(['period', 'revisitDays', 'excludeTest']);

const SECURITY_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
} as const;

type StrictParseResult =
  | { ok: true; filters: DashboardFilters }
  | { ok: false; details: string[] };

function parseStrictApiFilters(searchParams: URLSearchParams): StrictParseResult {
  const errors: string[] = [];
  const seenUnsupported = new Set<string>();

  for (const key of searchParams.keys()) {
    if (!ALLOWED_QUERY_KEYS.has(key) && !seenUnsupported.has(key)) {
      seenUnsupported.add(key);
      errors.push(`unsupported query parameter: ${key}`);
    }
  }

  for (const key of ALLOWED_QUERY_KEYS) {
    if (searchParams.getAll(key).length > 1) {
      errors.push(`duplicate query parameter: ${key}`);
    }
  }

  const rawPeriod = searchParams.get('period');
  let period: PeriodPreset = DEFAULT_DASHBOARD_FILTERS.period;
  if (rawPeriod !== null) {
    if ((PERIOD_PRESETS as readonly string[]).includes(rawPeriod)) {
      period = rawPeriod as PeriodPreset;
    } else {
      errors.push(`invalid period: expected one of ${PERIOD_PRESETS.join(', ')}`);
    }
  }

  const rawRevisit = searchParams.get('revisitDays');
  let revisitDays: RevisitDaysPreset = DEFAULT_DASHBOARD_FILTERS.revisitDays;
  if (rawRevisit !== null) {
    const parsedNum = Number(rawRevisit);
    if (
      /^\d+$/.test(rawRevisit) &&
      (REVISIT_DAYS_PRESETS as readonly number[]).includes(parsedNum)
    ) {
      revisitDays = parsedNum as RevisitDaysPreset;
    } else {
      errors.push(`invalid revisitDays: expected one of ${REVISIT_DAYS_PRESETS.join(', ')}`);
    }
  }

  const rawExclude = searchParams.get('excludeTest');
  let excludeTest: boolean = DEFAULT_DASHBOARD_FILTERS.excludeTest;
  if (rawExclude !== null) {
    if (rawExclude === 'true') {
      excludeTest = true;
    } else if (rawExclude === 'false') {
      excludeTest = false;
    } else {
      errors.push('invalid excludeTest: expected true or false');
    }
  }

  if (errors.length > 0) {
    return { ok: false, details: errors };
  }

  return {
    ok: true,
    filters: { period, revisitDays, excludeTest },
  };
}

export async function GET(request: NextRequest) {
  await connection();

  const parsed = parseStrictApiFilters(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        error: 'INVALID_QUERY_PARAMETERS',
        details: parsed.details,
        allowedParams: ['period', 'revisitDays', 'excludeTest'],
      },
      {
        status: 400,
        headers: {
          ...SECURITY_HEADERS,
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  try {
    const payload = await getCachedDashboardPayload(
      parsed.filters.period,
      parsed.filters.revisitDays,
      parsed.filters.excludeTest,
    );

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=60',
      },
    });
  } catch (err) {
    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.error(`[api/analytics] failed (${safeName})`);
    return NextResponse.json(
      {
        error: 'ANALYTICS_UNAVAILABLE',
        message: 'Failed to compute analytics payload',
      },
      {
        status: 503,
        headers: {
          ...SECURITY_HEADERS,
          'Cache-Control': 'no-store',
        },
      },
    );
  }
}
