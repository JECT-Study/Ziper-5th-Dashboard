import 'server-only';
import { readFileSync } from 'node:fs';
import postgres, { type Sql } from 'postgres';
import { getServerEnv } from '@/lib/env';

export type AnalyticsSql = Sql;

function resolveSslConfig(
  databaseUrl: string,
  certPath: string | null,
  certBase64: string | null,
): postgres.Options<Record<string, never>>['ssl'] {
  let sslMode: string | null = null;
  try {
    sslMode = new URL(databaseUrl).searchParams.get('sslmode');
  } catch {
    sslMode = null;
  }

  if (sslMode === 'disable') {
    return false;
  }

  const ca = certBase64
    ? Buffer.from(certBase64, 'base64').toString('utf-8')
    : certPath
      ? readFileSync(certPath, 'utf-8')
      : undefined;

  if (sslMode === 'verify-full' || ca) {
    return {
      rejectUnauthorized: true,
      ...(ca ? { ca } : {}),
    };
  }

  if (sslMode === 'require') {
    return 'require';
  }

  return 'prefer';
}

export function createAnalyticsSqlClient(options?: {
  databaseUrl?: string;
  certPath?: string | null;
  certBase64?: string | null;
  max?: number;
}): AnalyticsSql {
  const env = options?.databaseUrl ? null : getServerEnv();
  const databaseUrl = options?.databaseUrl ?? env?.databaseUrl;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured');
  }

  const ssl = resolveSslConfig(
    databaseUrl,
    options?.certPath ?? env?.databaseSslRootCert ?? null,
    options?.certBase64 ?? env?.databaseSslRootCertBase64 ?? null,
  );

  return postgres(databaseUrl, {
    ssl,
    max: options?.max ?? 1,
    idle_timeout: 5,
    max_lifetime: 60,
    connect_timeout: 5,
    prepare: false,
    fetch_types: false,
    onnotice: () => {
      // Suppress PostgreSQL NOTICE noise in serverless logs
    },
  });
}

/**
 * 서버리스(Vercel) 환경에서는 함수 동결·재개(freeze/thaw) 사이 Supavisor가 유휴 소켓을 끊어
 * 모듈 전역 커넥션 풀이 반개방(half-open) 좀비 소켓으로 멈출 수 있다.
 * BFF 캐시('use cache', TTL 3분)가 DB 호출을 흡수하므로, 캐시 미스·헬스 체크 시
 * 호출 단위로 1개 커넥션을 열고 종료 시 즉시 닫아 좀비 소켓과 유휴 점유를 원천 차단한다.
 */
export async function withAnalyticsSql<T>(fn: (sql: AnalyticsSql) => Promise<T>): Promise<T> {
  const sql = createAnalyticsSqlClient({ max: 1 });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 2 }).catch(() => {});
  }
}
