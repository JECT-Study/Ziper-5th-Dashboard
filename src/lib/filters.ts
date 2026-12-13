import { z } from 'zod';

export const PERIOD_PRESETS = ['7d', '14d', '30d', '90d', 'all'] as const;
export const REVISIT_DAYS_PRESETS = [1, 3, 7, 14] as const;

export type PeriodPreset = (typeof PERIOD_PRESETS)[number];
export type RevisitDaysPreset = (typeof REVISIT_DAYS_PRESETS)[number];

export const dashboardFilterSchema = z.object({
  period: z.enum(PERIOD_PRESETS).default('30d'),
  revisitDays: z.coerce
    .number()
    .refine(
      (value): value is RevisitDaysPreset =>
        (REVISIT_DAYS_PRESETS as readonly number[]).includes(value),
      'Unsupported revisitDays preset',
    )
    .default(7),
  excludeTest: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => (typeof value === 'boolean' ? value : value === 'true'))
    .default(true),
});

export type DashboardFilters = z.infer<typeof dashboardFilterSchema>;

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = {
  period: '30d',
  revisitDays: 7,
  excludeTest: true,
};

export function parseDashboardFilters(
  raw: Record<string, string | string[] | undefined>,
): DashboardFilters {
  const pickFirst = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;

  const result = dashboardFilterSchema.safeParse({
    period: pickFirst(raw.period),
    revisitDays: pickFirst(raw.revisitDays),
    excludeTest: pickFirst(raw.excludeTest),
  });

  return result.success ? result.data : DEFAULT_DASHBOARD_FILTERS;
}
