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
    connection: {
      TimeZone: 'Asia/Seoul',
    },
    onnotice: () => {
      // Suppress PostgreSQL NOTICE noise in serverless logs
    },
  });
}

const globalForDb = globalThis as unknown as {
  __ziperAnalyticsSql?: AnalyticsSql;
};

export function getAnalyticsSql(): AnalyticsSql {
  if (!globalForDb.__ziperAnalyticsSql) {
    globalForDb.__ziperAnalyticsSql = createAnalyticsSqlClient();
  }
  return globalForDb.__ziperAnalyticsSql;
}
