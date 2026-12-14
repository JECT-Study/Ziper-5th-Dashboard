import { writeFileSync } from 'node:fs';
import {
  DashboardPayloadSchema,
  HealthResponseSchema,
  type DashboardPayloadParsed,
} from '../src/lib/analytics/schema';
import {
  collectDashboardInvariantViolations,
  scanPiiLeaks,
} from '../src/lib/analytics/invariants';
import { isStatementTimeoutWithinContract } from '../src/lib/analytics/view-contract';

interface CheckResult {
  name: string;
  endpoint: string;
  passed: boolean;
  status: number | string;
  latencyMs: number;
  detail: string;
}

interface CliOptions {
  baseUrl: string;
  expectSource: 'supabase' | 'mock' | 'any';
  bypassSecret: string | null;
  markdownOut: string | null;
}

function parseArgs(argv: string[]): CliOptions {
  let baseUrl = process.env.API_CONTRACT_BASE_URL ?? '';
  let expectSource: CliOptions['expectSource'] = 'any';
  let bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || null;
  let markdownOut: string | null = null;

  for (const arg of argv) {
    if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length);
    } else if (arg.startsWith('--expect-source=')) {
      const v = arg.slice('--expect-source='.length);
      if (v === 'supabase' || v === 'mock' || v === 'any') {
        expectSource = v;
      } else {
        throw new Error(`Invalid --expect-source value: ${v}`);
      }
    } else if (arg.startsWith('--bypass-secret=')) {
      bypassSecret = arg.slice('--bypass-secret='.length) || null;
    } else if (arg.startsWith('--markdown-out=')) {
      markdownOut = arg.slice('--markdown-out='.length) || null;
    }
  }

  if (!baseUrl) {
    throw new Error('Missing --base-url=<url> (or API_CONTRACT_BASE_URL)');
  }

  return {
    baseUrl: baseUrl.replace(/\/+$/, ''),
    expectSource,
    bypassSecret,
    markdownOut,
  };
}

async function timedFetch(
  url: string,
  init: RequestInit,
  bypassSecret: string | null,
): Promise<{ response: Response; latencyMs: number }> {
  const headers = new Headers(init.headers);
  if (bypassSecret) {
    headers.set('x-vercel-protection-bypass', bypassSecret);
  }
  const started = Date.now();
  const response = await fetch(url, {
    ...init,
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  return { response, latencyMs: Date.now() - started };
}

function assertSecurityHeaders(headers: Headers): string[] {
  const issues: string[] = [];
  const robots = headers.get('x-robots-tag');
  if (robots !== 'noindex, nofollow') {
    issues.push(`X-Robots-Tag expected "noindex, nofollow", got ${JSON.stringify(robots)}`);
  }
  return issues;
}

function renderMarkdownReport(
  options: CliOptions,
  results: readonly CheckResult[],
  healthSummary: string,
): string {
  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  const allPassed = passedCount === totalCount;
  const badge = allPassed ? '✅ PASS' : '❌ FAIL';

  const lines: string[] = [
    `## ${badge} Live API & SQL View Contract Verification`,
    '',
    `- **Target**: \`${options.baseUrl}\``,
    `- **Checks**: **${passedCount} / ${totalCount}** passed`,
    `- **Health & SQL View Status**: ${healthSummary}`,
    '',
    '| Check | Endpoint | Status | Latency | Result | Detail |',
    '| --- | --- | :---: | ---: | :---: | --- |',
  ];

  for (const r of results) {
    const icon = r.passed ? '✅' : '❌';
    const safeDetail = r.detail.replaceAll('|', '\\|').replaceAll('\n', ' ');
    lines.push(
      `| ${r.name} | \`${r.endpoint}\` | \`${r.status}\` | ${r.latencyMs}ms | ${icon} | ${safeDetail} |`,
    );
  }

  return lines.join('\n') + '\n';
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const results: CheckResult[] = [];
  let healthSummary = 'not checked';

  // 1. GET /api/health
  {
    const endpoint = '/api/health';
    try {
      const { response, latencyMs } = await timedFetch(
        `${options.baseUrl}${endpoint}`,
        { method: 'GET' },
        options.bypassSecret,
      );
      const body = await response.json();
      const issues: string[] = [...assertSecurityHeaders(response.headers)];

      if (response.status !== 200) {
        issues.push(`HTTP status ${response.status} !== 200`);
      }
      const cacheControl = response.headers.get('cache-control') ?? '';
      if (!cacheControl.includes('no-store')) {
        issues.push(`Cache-Control must include no-store (got "${cacheControl}")`);
      }

      const parsed = HealthResponseSchema.safeParse(body);
      if (!parsed.success) {
        issues.push(`HealthResponseSchema failed: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
      } else {
        const h = parsed.data;
        healthSummary = `\`dataSource=${h.dataSource}\`, views **${h.views.verifiedCount}/${h.views.expectedCount}**, readOnly=\`${h.database.readOnlyEnforced}\`, timeout=\`${h.database.statementTimeout ?? 'n/a'}\``;
        if (h.status !== 'ok') issues.push(`health.status=${h.status}`);
        if (!h.views.schemaContractValid) {
          issues.push(
            `view contract invalid: missing=[${h.views.missingViews.join(',')}] mismatches=[${h.views.columnMismatches.join('; ')}] pii=[${h.views.piiViolations.join(',')}]`,
          );
        }
        if (options.expectSource !== 'any' && h.dataSource !== options.expectSource) {
          issues.push(`expected dataSource="${options.expectSource}", got "${h.dataSource}"`);
        }
        if (h.dataSource === 'supabase' && h.database.readOnlyEnforced !== true) {
          issues.push(`database.readOnlyEnforced must be true in supabase mode`);
        }
        if (
          h.dataSource === 'supabase' &&
          !isStatementTimeoutWithinContract(h.database.statementTimeout)
        ) {
          issues.push(
            `database.statementTimeout must be > 0 and <= 5s in supabase mode (got ${JSON.stringify(h.database.statementTimeout)})`,
          );
        }
      }

      const pii = scanPiiLeaks(body);
      if (pii.length > 0) issues.push(`PII leaks: ${pii.join('; ')}`);

      results.push({
        name: 'Health & 8-View SQL Contract',
        endpoint,
        passed: issues.length === 0,
        status: response.status,
        latencyMs,
        detail: issues.length === 0 ? healthSummary : issues.join(' | '),
      });
    } catch (err) {
      results.push({
        name: 'Health & 8-View SQL Contract',
        endpoint,
        passed: false,
        status: 'ERR',
        latencyMs: 0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 2. GET /api/analytics matrix
  const matrixCases = [
    {
      name: 'Analytics default (30d/7d/exclude)',
      endpoint: '/api/analytics',
      expectedFilters: { period: '30d', revisitDays: 7, excludeTest: true },
    },
    {
      name: 'Analytics Q1 immature (7d/7d)',
      endpoint: '/api/analytics?period=7d&revisitDays=7&excludeTest=true',
      expectedFilters: { period: '7d', revisitDays: 7, excludeTest: true },
    },
    {
      name: 'Analytics Q1 immature (7d/14d)',
      endpoint: '/api/analytics?period=7d&revisitDays=14&excludeTest=true',
      expectedFilters: { period: '7d', revisitDays: 14, excludeTest: true },
    },
    {
      name: 'Analytics Q1 boundary (14d/14d)',
      endpoint: '/api/analytics?period=14d&revisitDays=14&excludeTest=true',
      expectedFilters: { period: '14d', revisitDays: 14, excludeTest: true },
    },
    {
      name: 'Analytics includeTest (30d/7d/false)',
      endpoint: '/api/analytics?period=30d&revisitDays=7&excludeTest=false',
      expectedFilters: { period: '30d', revisitDays: 7, excludeTest: false },
    },
    {
      name: 'Analytics Q6 all-period (all/1d)',
      endpoint: '/api/analytics?period=all&revisitDays=1&excludeTest=true',
      expectedFilters: { period: 'all', revisitDays: 1, excludeTest: true },
    },
  ] as const;

  const excludeTruePayloads: DashboardPayloadParsed[] = [];

  for (const tc of matrixCases) {
    try {
      const { response, latencyMs } = await timedFetch(
        `${options.baseUrl}${tc.endpoint}`,
        { method: 'GET' },
        options.bypassSecret,
      );
      const body = await response.json();
      const issues: string[] = [...assertSecurityHeaders(response.headers)];

      if (response.status !== 200) {
        issues.push(`HTTP status ${response.status} !== 200`);
      }

      const parsed = DashboardPayloadSchema.safeParse(body);
      if (!parsed.success) {
        const summary = parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ');
        issues.push(`Strict Zod schema failed: ${summary}`);
      } else {
        const payload = parsed.data;
        if (options.expectSource !== 'any' && payload.freshness.dataSource !== options.expectSource) {
          issues.push(
            `expected dataSource="${options.expectSource}", got "${payload.freshness.dataSource}"`,
          );
        }
        if (
          payload.filters.period !== tc.expectedFilters.period ||
          payload.filters.revisitDays !== tc.expectedFilters.revisitDays ||
          payload.filters.excludeTest !== tc.expectedFilters.excludeTest
        ) {
          issues.push(`filters echo mismatch: ${JSON.stringify(payload.filters)}`);
        }
        const invariantViolations = collectDashboardInvariantViolations(payload);
        if (invariantViolations.length > 0) {
          issues.push(`Invariants: ${invariantViolations.slice(0, 3).join('; ')}`);
        }
        if (tc.expectedFilters.excludeTest) {
          excludeTruePayloads.push(payload);
        }
      }

      results.push({
        name: tc.name,
        endpoint: tc.endpoint,
        passed: issues.length === 0,
        status: response.status,
        latencyMs,
        detail:
          issues.length === 0
            ? 'strict schema + Q1~Q8 invariants + 0 PII leaks'
            : issues.join(' | '),
      });
    } catch (err) {
      results.push({
        name: tc.name,
        endpoint: tc.endpoint,
        passed: false,
        status: 'ERR',
        latencyMs: 0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Cross-request Q6 check: KPI-02 latestCompletedWeek must stay identical across periods
  if (excludeTruePayloads.length >= 2) {
    const baseline = JSON.stringify(excludeTruePayloads[0].kpi02.latestCompletedWeek);
    const mismatched = excludeTruePayloads.find(
      (p) => JSON.stringify(p.kpi02.latestCompletedWeek) !== baseline,
    );
    results.push({
      name: 'Cross-request Q6 latestCompletedWeek invariance',
      endpoint: '/api/analytics (7d/14d/30d/all)',
      passed: !mismatched,
      status: !mismatched ? 'OK' : 'DIFF',
      latencyMs: 0,
      detail: !mismatched
        ? `Identical snapshot across ${excludeTruePayloads.length} periods`
        : `Snapshot drifted on period=${mismatched.filters.period}`,
    });
  }

  // 3. Negative security & whitelist guardrail probes
  const negativeProbes = [
    {
      name: 'Guardrail: reject invalid period',
      endpoint: '/api/analytics?period=999d',
      method: 'GET',
      expectedStatus: 400,
    },
    {
      name: 'Guardrail: reject invalid revisitDays',
      endpoint: '/api/analytics?revisitDays=99',
      method: 'GET',
      expectedStatus: 400,
    },
    {
      name: 'Guardrail: reject unknown cache-bust param',
      endpoint: '/api/analytics?startDate=2025-01-01',
      method: 'GET',
      expectedStatus: 400,
    },
    {
      name: 'Guardrail: reject duplicate query parameter',
      endpoint: '/api/analytics?period=7d&period=365d',
      method: 'GET',
      expectedStatus: 400,
    },
    {
      name: 'Guardrail: reject POST mutation on read-only API',
      endpoint: '/api/analytics',
      method: 'POST',
      expectedStatus: 405,
    },
  ] as const;

  for (const probe of negativeProbes) {
    try {
      const { response, latencyMs } = await timedFetch(
        `${options.baseUrl}${probe.endpoint}`,
        { method: probe.method },
        options.bypassSecret,
      );
      const passed = response.status === probe.expectedStatus;
      results.push({
        name: probe.name,
        endpoint: `${probe.method} ${probe.endpoint}`,
        passed,
        status: response.status,
        latencyMs,
        detail: passed
          ? `Rejected with HTTP ${probe.expectedStatus}`
          : `Expected HTTP ${probe.expectedStatus}, got ${response.status}`,
      });
    } catch (err) {
      results.push({
        name: probe.name,
        endpoint: `${probe.method} ${probe.endpoint}`,
        passed: false,
        status: 'ERR',
        latencyMs: 0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 4. SSR HTML smoke check
  {
    const endpoint = '/';
    try {
      const { response, latencyMs } = await timedFetch(
        `${options.baseUrl}${endpoint}`,
        { method: 'GET' },
        options.bypassSecret,
      );
      const html = await response.text();
      const issues: string[] = [...assertSecurityHeaders(response.headers)];
      if (response.status !== 200) issues.push(`HTTP status ${response.status} !== 200`);
      if (!html.includes('Ziper 대시보드')) issues.push('Missing "Ziper 대시보드" in SSR HTML');
      if (/qa-secret@ziper\.internal|bcrypt\$|sha256_secret/i.test(html)) {
        issues.push('Detected sensitive/PII token inside SSR HTML');
      }
      results.push({
        name: 'SSR Page Smoke & Noindex Check',
        endpoint,
        passed: issues.length === 0,
        status: response.status,
        latencyMs,
        detail: issues.length === 0 ? 'HTTP 200, PPR shell rendered, noindex verified' : issues.join(' | '),
      });
    } catch (err) {
      results.push({
        name: 'SSR Page Smoke & Noindex Check',
        endpoint,
        passed: false,
        status: 'ERR',
        latencyMs: 0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const report = renderMarkdownReport(options, results, healthSummary);
  console.log(report);

  if (options.markdownOut) {
    writeFileSync(options.markdownOut, report, 'utf-8');
  }

  const failed = results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.error(`API contract verification FAILED (${failed.length} failed check(s)).`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
