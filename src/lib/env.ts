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

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_SSL_ROOT_CERT: z.string().optional(),
  EXCLUDED_USER_IDS: excludedUserIdsSchema,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }
  cachedEnv = serverEnvSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_SSL_ROOT_CERT: process.env.DATABASE_SSL_ROOT_CERT || undefined,
    EXCLUDED_USER_IDS: process.env.EXCLUDED_USER_IDS,
  });
  return cachedEnv;
}
