import 'server-only';
import { z } from 'zod';

const excludedUserIdsSchema = z
  .string()
  .optional()
  .default('')
  .transform((raw) =>
    raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0),
  )
  .pipe(z.array(z.string().regex(/^\d+$/, 'EXCLUDED_USER_IDS must contain positive integer IDs')))
  .transform((ids) => ids.map((id) => Number(id)));

const dataSourceEnvSchema = z.enum(['supabase', 'mock']).optional();

const runtimeEnvSchema = z.object({
  DASHBOARD_DATA_SOURCE: dataSourceEnvSchema,
  DATABASE_URL: z.string().optional(),
  DATABASE_SSL_ROOT_CERT: z.string().optional(),
  DATABASE_SSL_ROOT_CERT_BASE64: z.string().optional(),
  EXCLUDED_USER_IDS: excludedUserIdsSchema,
});

export interface ServerEnv {
  dataSource: 'supabase' | 'mock';
  databaseUrl: string | null;
  databaseSslRootCert: string | null;
  databaseSslRootCertBase64: string | null;
  excludedUserIds: readonly number[];
}

export function resolveServerEnv(rawEnv: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = runtimeEnvSchema.parse({
    DASHBOARD_DATA_SOURCE: rawEnv.DASHBOARD_DATA_SOURCE || undefined,
    DATABASE_URL: rawEnv.DATABASE_URL?.trim() || undefined,
    DATABASE_SSL_ROOT_CERT: rawEnv.DATABASE_SSL_ROOT_CERT?.trim() || undefined,
    DATABASE_SSL_ROOT_CERT_BASE64: rawEnv.DATABASE_SSL_ROOT_CERT_BASE64?.trim() || undefined,
    EXCLUDED_USER_IDS: rawEnv.EXCLUDED_USER_IDS,
  });

  const resolvedSource: 'supabase' | 'mock' =
    parsed.DASHBOARD_DATA_SOURCE ?? (parsed.DATABASE_URL ? 'supabase' : 'mock');

  if (resolvedSource === 'supabase' && !parsed.DATABASE_URL) {
    throw new Error('DATABASE_URL is required when DASHBOARD_DATA_SOURCE=supabase');
  }

  return {
    dataSource: resolvedSource,
    databaseUrl: parsed.DATABASE_URL ?? null,
    databaseSslRootCert: parsed.DATABASE_SSL_ROOT_CERT ?? null,
    databaseSslRootCertBase64: parsed.DATABASE_SSL_ROOT_CERT_BASE64 ?? null,
    excludedUserIds: parsed.EXCLUDED_USER_IDS,
  };
}

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }
  cachedEnv = resolveServerEnv(process.env);
  return cachedEnv;
}

export function resetServerEnvCacheForTests(): void {
  cachedEnv = null;
}
