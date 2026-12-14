import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkPostgresAnalyticsHealth,
  PostgresDashboardDataProvider,
} from '@/lib/analytics/postgres-provider';
import { DashboardPayloadSchema } from '@/lib/analytics/schema';
import { collectDashboardInvariantViolations } from '@/lib/analytics/invariants';
import {
  ANALYTICS_SCHEMA_NAME,
  diffViewContract,
  EXPECTED_VIEW_CONTRACTS,
  FORBIDDEN_RAW_TABLES,
  type ActualViewColumnRow,
} from '@/lib/analytics/view-contract';
import { setupPgContractDb, type PgTestContext } from './pg-harness';

const FIXED_NOW = new Date('2026-12-13T14:32:00+09:00');
const QA_USER_ID = 999;

const HAS_PG = Boolean(process.env.TEST_ADMIN_DATABASE_URL);

async function seedDeterministicDataset(ctx: PgTestContext): Promise<void> {
  const { adminSql } = ctx;

  await adminSql.unsafe(`
    TRUNCATE TABLE
      ziper.user_card_events,
      ziper.product_card_tags,
      ziper.product_board_card,
      ziper.product_cards,
      ziper.product_boards,
      ziper.sessions,
      ziper.auth_codes,
      ziper.oauth_signup_tickets,
      ziper.email_verification_failures,
      ziper.users,
      ziper.oauth_users
    RESTART IDENTITY CASCADE;
    DELETE FROM ziper.tags WHERE is_default = FALSE;
  `);

  // OAuth records (includes sensitive provider_id to test PII non-exposure)
  await adminSql.unsafe(`
    INSERT INTO ziper.oauth_users (id, provider, provider_id) OVERRIDING SYSTEM VALUE VALUES
      (1, 'KAKAO', 'kakao-secret-pid-001'),
      (2, 'NAVER', 'naver-secret-pid-002'),
      (3, 'APPLE', 'apple-secret-pid-003'),
      (5, 'KAKAO', 'kakao-secret-pid-005');
  `);

  // Users 1..6 (real) + 999 (QA test user excluded by default)
  // 30d window on 2026-12-13: 2026-11-14 00:00 KST .. 2026-12-13 14:32 KST
  // Prev 30d window: 2026-10-15 00:00 KST .. 2026-11-14 00:00 KST
  // Last completed ISO week: 2026-11-30 .. 2026-12-06 | This week: 2026-12-07 .. 2026-12-13
  await adminSql.unsafe(`
    INSERT INTO ziper.users (id, email, password_hash, nickname, status, created_at, oauth_connect)
    OVERRIDING SYSTEM VALUE VALUES
      (1, 'shopper@example.com', 'bcrypt$secret1', 'u1_shop', 'ACTIVE',    '2026-11-10T10:00:00+09:00', 1),
      (2, 'curator@example.com', 'bcrypt$secret2', 'u2_cura', 'ACTIVE',    '2026-11-16T10:00:00+09:00', 2),
      (3, 'collect@example.com', 'bcrypt$secret3', 'u3_coll', 'ACTIVE',    '2026-11-20T10:00:00+09:00', 3),
      (4, 'oneoff@example.com',  'bcrypt$secret4', 'u4_drop', 'WITHDRAWN', '2026-11-25T10:00:00+09:00', NULL),
      (5, 'recent@example.com',  'bcrypt$secret5', 'u5_new',  'ACTIVE',    '2026-12-09T10:00:00+09:00', 5),
      (6, 'legacy@example.com',  'bcrypt$secret6', 'u6_old',  'ACTIVE',    '2026-10-01T10:00:00+09:00', NULL),
      (999, 'qa-secret@ziper.internal', 'bcrypt$qa', 'qa_bot', 'ACTIVE',   '2026-12-02T09:00:00+09:00', NULL);
  `);

  // Sensitive sessions / auth_codes rows to verify PII isolation
  await adminSql.unsafe(`
    INSERT INTO ziper.sessions (user_id, user_agent, token_hash) VALUES
      (1, 'Ziper-iOS/1.0', 'sha256_secret_refresh_token_hash');
  `);

  // Product Boards:
  // User 1: default board (101) + 1 custom active board (102) => 2 active boards (HYP-04 multi-board TRUE, F-03 custom < 2)
  // User 2: default board (201) + 2 custom active boards (202, 203) => 3 active boards (HYP-04 TRUE & F-03 CURATOR custom >= 2)
  // User 3: default board (301) only => 1 active board
  await adminSql.unsafe(`
    INSERT INTO ziper.product_boards (id, user_id, name, modifiable, is_deleted, deleted_at, created_at)
    OVERRIDING SYSTEM VALUE VALUES
      (101, 1, '기본 보드', FALSE, FALSE, NULL, '2026-11-10T10:01:00+09:00'),
      (102, 1, '겨울 아우터', TRUE,  FALSE, NULL, '2026-11-16T11:00:00+09:00'),
      (201, 2, '기본 보드', FALSE, FALSE, NULL, '2026-11-16T10:01:00+09:00'),
      (202, 2, '출근룩',     TRUE,  FALSE, NULL, '2026-11-19T12:00:00+09:00'),
      (203, 2, '위시리스트', TRUE,  FALSE, NULL, '2026-11-26T12:00:00+09:00'),
      (301, 3, '기본 보드', FALSE, FALSE, NULL, '2026-11-20T10:01:00+09:00');
  `);

  // Default tag ('봄') + Custom Tags (Q2: User 1 owns a custom tag created BEFORE 30d window to verify ownership rule!)
  await adminSql.unsafe(`
    INSERT INTO ziper.tags (id, title, is_default, user_id, created_at)
    OVERRIDING SYSTEM VALUE VALUES
      (1,   '봄',        TRUE,  NULL, '2026-01-01T00:00:00+09:00'),
      (101, '내일입을옷', FALSE, 1,    '2026-11-11T10:00:00+09:00'),
      (102, '할인대기',   FALSE, 2,    '2026-11-20T10:00:00+09:00')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Product Cards:
  // User 1 (SHOPPER, mature first save 2026-11-15): 4 cards across 4 malls (무신사, 지그재그, 29cm.co.kr, wconcept.co.kr)
  // User 2 (CURATOR, mature first save 2026-11-18): 2 cards across 2 malls (에이블리, 무신사)
  // User 3 (COLLECTOR, mature first save 2026-11-22): 2 cards on Nov 22 + 1 card in last-week Dec 03 (무신사 only -> 1 mall)
  // User 4 (ONE_OFF, mature first save 2026-11-26): 1 card (29cm.co.kr with shop=NULL, MANUAL -> tests NULL is_supported_mall fix!)
  // User 5 (Recent unmatured, first save 2026-12-10 in this-week): 2 cards (m.29cm.co.kr w/ shop=NULL, 무신사)
  // User 6 (Legacy card saved 2026-10-10 before 30d): revisited on 2026-12-08 inside 30d (Q1 event rule!)
  // User 999 (QA excluded): 2 cards in last-week (Dec 02)
  await adminSql.unsafe(`
    INSERT INTO ziper.product_cards (
      id, user_id, product_url, product_title, price, memo, fallback_icon,
      status, shop, metadata_source, is_deleted, deleted_at, created_at
    ) OVERRIDING SYSTEM VALUE VALUES
      (1001, 1, 'https://www.musinsa.com/products/1001', '비공개 상품명 1', 59000, '비밀 메모 원문', 'TOP',
        'PURCHASED', '무신사', 'CLIENT', FALSE, NULL, '2026-11-15T10:00:00+09:00'),
      (1002, 1, 'https://zigzag.kr/catalog/1002', '비공개 상품명 2', 42000, NULL, 'SKIRT',
        'PLANNED', '지그재그', 'CLIENT', FALSE, NULL, '2026-11-15T11:00:00+09:00'),
      (1003, 1, 'https://www.29cm.co.kr/product/1003?utm=test', '비공개 상품명 3', 89000, '   ', 'PANTS',
        'PLANNED', NULL, 'MANUAL', FALSE, NULL, '2026-11-16T10:00:00+09:00'),
      (1004, 1, 'https://m.wconcept.co.kr/item/1004', '비공개 상품명 4', 120000, '세일때 사기', 'ACCESSORY',
        'PLANNED', 'W컨셉', 'CLIENT', FALSE, NULL, '2026-11-16T12:00:00+09:00'),

      (2001, 2, 'https://m.a-bly.com/goods/2001', '상품 2001', 31000, '핏 예쁨', 'TOP',
        'PLANNED', '에이블리', 'CLIENT', FALSE, NULL, '2026-11-18T10:00:00+09:00'),
      (2002, 2, 'https://www.musinsa.com/products/2002', '상품 2002', 64000, NULL, 'PANTS',
        'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-11-19T10:00:00+09:00'),

      (3001, 3, 'https://www.musinsa.com/products/3001', '상품 3001', 29000, NULL, 'TOP',
        'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-11-22T10:00:00+09:00'),
      (3002, 3, 'https://www.musinsa.com/products/3002', '상품 3002', 39000, NULL, 'TOP',
        'PLANNED', '무신사', 'MANUAL', FALSE, NULL, '2026-11-22T11:00:00+09:00'),
      (3003, 3, 'https://www.musinsa.com/products/3003', '상품 3003', 49000, NULL, 'TOP',
        'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-12-03T12:00:00+09:00'),

      (4001, 4, 'https://www.29cm.co.kr/item/4001?ref=share', '상품 4001', 72000, NULL, 'TOP',
        'PLANNED', NULL, 'MANUAL', FALSE, NULL, '2026-11-26T10:00:00+09:00'),

      (5001, 5, 'https://m.29cm.co.kr/item/5001#anchor', '상품 5001', 55000, NULL, 'TOP',
        'PLANNED', NULL, 'MANUAL', FALSE, NULL, '2026-12-10T10:00:00+09:00'),
      (5002, 5, 'https://www.musinsa.com/products/5002', '상품 5002', 65000, NULL, 'TOP',
        'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-12-10T11:00:00+09:00'),

      (6001, 6, 'https://www.musinsa.com/products/6001', '오래된 상품', 45000, NULL, 'TOP',
        'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-10-10T10:00:00+09:00'),

      (9991, 999, 'https://qa.internal.local/item/1', 'QA 상품 1', 1000, 'qa secret memo', 'TOP',
        'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-12-02T10:00:00+09:00'),
      (9992, 999, 'https://qa.internal.local/item/2', 'QA 상품 2', 2000, NULL, 'TOP',
        'PLANNED', NULL, 'MANUAL', FALSE, NULL, '2026-12-02T11:00:00+09:00');
  `);

  // Card-Tag links: Card 1001 has custom tag 101; Card 2001 has default tag (1 = '봄', should NOT count as custom tag card)
  await adminSql.unsafe(`
    INSERT INTO ziper.product_card_tags (card_id, tag_id, created_at) VALUES
      (1001, 101, '2026-11-15T10:05:00+09:00'),
      (2001, 1,   '2026-11-18T10:05:00+09:00');
  `);

  // Board-Card links:
  // Card 1001 in BOTH board 101 & 102 (active) => multi-board card count = 1
  // Card 2001 in board 201 (30s after create -> noise excluded from ORGANIZE_BOARD_LINK) and board 202 (+1 day -> counts as ORGANIZE_BOARD_LINK)
  await adminSql.unsafe(`
    INSERT INTO ziper.product_board_card (board_id, card_id, created_at, is_deleted, deleted_at) VALUES
      (101, 1001, '2026-11-15T10:00:10+09:00', FALSE, NULL),
      (102, 1001, '2026-11-16T11:05:00+09:00', FALSE, NULL),
      (201, 2001, '2026-11-18T10:00:30+09:00', FALSE, NULL),
      (202, 2001, '2026-11-19T12:10:00+09:00', FALSE, NULL);
  `);

  // User Card Events:
  // User 1 (SHOPPER):
  //   - Card 1001 OPEN_ORIGINAL_URL at +24h (1440 min) -> 2026-11-16T10:00:00+09:00
  //   - Card 1002 OPEN_ORIGINAL_URL at +72h (4320 min) -> 2026-11-18T11:00:00+09:00
  //     => Median latency of 2 opened cards (1440, 4320) = 2880 min = "2일"!
  //   - Card 1001 VIEW_DETAIL at +8d (2026-11-23T10:00:00+09:00) -> counts for 7d+ retention & KPI-04(7d) revisit!
  // User 2 (CURATOR):
  //   - Card 2001 VIEW_DETAIL at +10d (2026-11-28T10:00:00+09:00) -> counts for 7d+ retention & KPI-04(7d) revisit!
  // User 6 (Legacy card 6001 saved Oct 10):
  //   - VIEW_DETAIL on 2026-12-08T10:00:00+09:00 -> counts in KPI-04 weeklyEvents (Q1 event rule) even though card was saved before 30d!
  //   - OPEN_ORIGINAL_URL on 2026-12-08T10:05:00+09:00 -> counts in KPI-05 weeklyRows (Q1 event rule), NOT in period-saved-card CTR!
  await adminSql.unsafe(`
    INSERT INTO ziper.user_card_events (user_id, card_id, event_type, viewed_at) VALUES
      (1, 1001, 'OPEN_ORIGINAL_URL', '2026-11-16T10:00:00+09:00'),
      (1, 1002, 'OPEN_ORIGINAL_URL', '2026-11-18T11:00:00+09:00'),
      (1, 1001, 'VIEW_DETAIL',       '2026-11-23T10:00:00+09:00'),
      (2, 2001, 'VIEW_DETAIL',       '2026-11-28T10:00:00+09:00'),
      (6, 6001, 'VIEW_DETAIL',       '2026-12-08T10:00:00+09:00'),
      (6, 6001, 'OPEN_ORIGINAL_URL', '2026-12-08T10:05:00+09:00');
  `);
}

describe.skipIf(!HAS_PG)('PostgreSQL 17 SQL View, PII Isolation, Drift & Seed E2E Contract', () => {
  let ctx: PgTestContext;

  beforeAll(async () => {
    ctx = await setupPgContractDb();
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.cleanup();
    }
  });

  describe('1. SQL View Schema Snapshot & /api/health Readiness (8 views)', () => {
    it('matches exact column names, ordinal positions, and PostgreSQL udt_name for all 8 views', async () => {
      const rows = await ctx.roSql<ActualViewColumnRow[]>`
        SELECT
          table_name,
          column_name,
          ordinal_position::int AS ordinal_position,
          udt_name
        FROM information_schema.columns
        WHERE table_schema = ${ANALYTICS_SCHEMA_NAME}
        ORDER BY table_name ASC, ordinal_position ASC
      `;

      const diff = diffViewContract(
        rows.map((r) => ({ ...r, ordinal_position: Number(r.ordinal_position) })),
      );
      expect(diff.missingViews).toEqual([]);
      expect(diff.unexpectedViews).toEqual([]);
      expect(diff.columnMismatches).toEqual([]);
      expect(diff.piiViolations).toEqual([]);
      expect(diff.verifiedViewCount).toBe(EXPECTED_VIEW_CONTRACTS.length);
      expect(diff.valid).toBe(true);
    });

    it('reports status=ok, readOnlyEnforced=true, statementTimeout=5s via checkPostgresAnalyticsHealth', async () => {
      const health = await checkPostgresAnalyticsHealth(ctx.roSql, FIXED_NOW);
      expect(health.status).toBe('ok');
      expect(health.dataSource).toBe('supabase');
      expect(health.database.reachable).toBe(true);
      expect(health.database.readOnlyEnforced).toBe(true);
      expect(health.database.statementTimeout).toBe('5s');
      expect(health.views.verifiedCount).toBe(8);
      expect(health.views.schemaContractValid).toBe(true);
    });
  });

  describe('2. SQL View Drift Immediate-Failure Proof (Mutation Tests)', () => {
    it('rejects a writable connection even if every view is valid', async () => {
      const session = await ctx.roSql.reserve();
      try {
        await session`SET default_transaction_read_only = off`;
        const health = await checkPostgresAnalyticsHealth(session, FIXED_NOW);
        expect(health.views.schemaContractValid).toBe(true);
        expect(health.database.readOnlyEnforced).toBe(false);
        expect(health.status).toBe('error');
      } finally {
        await session`RESET default_transaction_read_only`;
        session.release();
      }
    });

    it('rejects disabled (0) or excessive (30s) statement_timeout even if every view is valid', async () => {
      const session = await ctx.roSql.reserve();
      try {
        await session`SET statement_timeout = 0`;
        const disabledHealth = await checkPostgresAnalyticsHealth(session, FIXED_NOW);
        expect(disabledHealth.views.schemaContractValid).toBe(true);
        expect(disabledHealth.database.statementTimeout).toBe('0');
        expect(disabledHealth.status).toBe('error');

        await session`SET statement_timeout = '30s'`;
        const slowHealth = await checkPostgresAnalyticsHealth(session, FIXED_NOW);
        expect(slowHealth.views.schemaContractValid).toBe(true);
        expect(slowHealth.database.statementTimeout).toBe('30s');
        expect(slowHealth.status).toBe('error');
      } finally {
        await session`RESET statement_timeout`;
        session.release();
      }
    });

    it('reports verifiedCount=7 (no double decrement) when one view (v_tags) is dropped', async () => {
      try {
        await ctx.adminSql.unsafe(`DROP VIEW ziper_analytics.v_tags`);
        const health = await checkPostgresAnalyticsHealth(ctx.roSql, FIXED_NOW);
        expect(health.status).toBe('error');
        expect(health.views.missingViews).toEqual(['v_tags']);
        expect(health.views.verifiedCount).toBe(7);
      } finally {
        await ctx.reapplyBootstrapViews();
      }
    });

    it('fails the SELECT probe even if the view still has the correct columns', async () => {
      try {
        await ctx.adminSql.unsafe(`
          CREATE OR REPLACE VIEW ziper_analytics.v_tags AS
          SELECT id AS tag_id, user_id, is_default, created_at
          FROM ziper.tags WHERE 1 / 0 = 1
        `);
        const health = await checkPostgresAnalyticsHealth(ctx.roSql, FIXED_NOW);
        expect(health.status).toBe('error');
        expect(health.views.verifiedCount).toBe(7);
        expect(health.views.columnMismatches).toEqual(['v_tags: SELECT probe failed']);
      } finally {
        await ctx.reapplyBootstrapViews();
      }
    });

    it('immediately fails contract & health check when a view column is dropped', async () => {
      try {
        await ctx.adminSql.unsafe(`
          DROP VIEW ziper_analytics.v_product_cards;
          CREATE VIEW ziper_analytics.v_product_cards AS
          SELECT
            pc.id AS card_id,
            pc.user_id,
            pc.shop,
            NULL::text AS normalized_host,
            NULL::text AS mall_key,
            FALSE AS is_supported_mall,
            pc.metadata_source,
            pc.status,
            pc.is_deleted,
            pc.deleted_at,
            pc.created_at
          FROM ziper.product_cards pc;
          GRANT SELECT ON ziper_analytics.v_product_cards TO ziper_dashboard_ro;
        `);

        const health = await checkPostgresAnalyticsHealth(ctx.roSql, FIXED_NOW);
        expect(health.status).toBe('error');
        expect(health.views.schemaContractValid).toBe(false);
        expect(
          health.views.columnMismatches.some((m) => m.includes('missing column "has_memo"')),
        ).toBe(true);
      } finally {
        await ctx.reapplyBootstrapViews();
      }
    });

    it('immediately fails contract & health check when a view column type drifts (int8 -> int4)', async () => {
      try {
        await ctx.adminSql.unsafe(`
          DROP VIEW ziper_analytics.v_users;
          CREATE VIEW ziper_analytics.v_users AS
          SELECT
            u.id::int4 AS user_id,
            u.status,
            COALESCE(ou.provider, 'EMAIL') AS auth_provider,
            u.created_at
          FROM ziper.users u
          LEFT JOIN ziper.oauth_users ou ON ou.id = u.oauth_connect;
          GRANT SELECT ON ziper_analytics.v_users TO ziper_dashboard_ro;
        `);

        const health = await checkPostgresAnalyticsHealth(ctx.roSql, FIXED_NOW);
        expect(health.status).toBe('error');
        expect(health.views.schemaContractValid).toBe(false);
        expect(
          health.views.columnMismatches.some((m) =>
            m.includes('v_users.user_id: expected udt_name="int8", got "int4"'),
          ),
        ).toBe(true);
      } finally {
        await ctx.reapplyBootstrapViews();
      }
    });

    it('immediately fails contract & flags PII violation if email is added to a view', async () => {
      try {
        await ctx.adminSql.unsafe(`
          CREATE OR REPLACE VIEW ziper_analytics.v_users AS
          SELECT
            u.id AS user_id,
            u.status,
            COALESCE(ou.provider, 'EMAIL') AS auth_provider,
            u.created_at,
            u.email
          FROM ziper.users u
          LEFT JOIN ziper.oauth_users ou ON ou.id = u.oauth_connect;
          GRANT SELECT ON ziper_analytics.v_users TO ziper_dashboard_ro;
        `);

        const health = await checkPostgresAnalyticsHealth(ctx.roSql, FIXED_NOW);
        expect(health.status).toBe('error');
        expect(health.views.piiViolations).toContain('v_users.email');
      } finally {
        await ctx.reapplyBootstrapViews();
      }
    });
  });

  describe('3. Read-Only Role & PII Isolation Security Enforcement', () => {
    it('denies SELECT on every raw ziper.* table for ziper_dashboard_ro (42501)', async () => {
      for (const rawTable of FORBIDDEN_RAW_TABLES) {
        let errorCode: string | null = null;
        try {
          await ctx.roSql.unsafe(`SELECT 1 FROM ${rawTable} LIMIT 1`);
        } catch (err) {
          errorCode = (err as { code?: string }).code ?? 'UNKNOWN';
        }
        expect(errorCode, `${rawTable} must deny SELECT to ziper_dashboard_ro`).toBe('42501');
      }
    });

    it('exposes zero metadata rows for raw ziper schema and blocks all writes', async () => {
      const rawMeta = await ctx.roSql`
        SELECT table_name FROM information_schema.columns WHERE table_schema = 'ziper'
      `;
      expect(rawMeta.length).toBe(0);

      let writeErrCode: string | null = null;
      try {
        await ctx.roSql.unsafe(`CREATE TEMP TABLE should_fail (id int)`);
      } catch (err) {
        writeErrCode = (err as { code?: string }).code ?? 'UNKNOWN';
      }
      expect(writeErrCode).toBe('25006'); // read_only_sql_transaction
    });
  });

  describe('4. Empty Database Edge Cases (Q8 Zero-Denominator Safety)', () => {
    it('returns valid strict payload with null rates (never 0.0% / NaN) on an empty database', async () => {
      const provider = new PostgresDashboardDataProvider(ctx.roSql, [QA_USER_ID], () => FIXED_NOW);
      for (const period of ['7d', '30d', 'all'] as const) {
        const payload = await provider.getDashboardPayload({
          period,
          revisitDays: 7,
          excludeTest: true,
        });
        expect(DashboardPayloadSchema.safeParse(payload).success).toBe(true);
        expect(collectDashboardInvariantViolations(payload)).toEqual([]);
        expect(payload.kpi01.snapshot.totalCount).toBe(0);
        expect(payload.kpi01.snapshot.withdrawnSharePct).toBeNull();
        expect(payload.kpi03.summary.returnRatePct).toBeNull();
        expect(payload.kpi03.summary.emptyReason).not.toBeNull();
        expect(payload.kpi04.rate.cardRatePct).toBeNull();
        expect(payload.kpi05.rate.cardCtrPct).toBeNull();
        expect(payload.kpi05.firstLatency.medianMinutes).toBeNull();
        expect(payload.hypotheses.multiMallSummary.twoPlusRatePct).toBeNull();
        expect(payload.hypotheses.contextUsage.memo.cardRatePct).toBeNull();
      }
    });
  });

  describe('5. Deterministic Seeded Dataset Exact E2E Verification', () => {
    beforeAll(async () => {
      await seedDeterministicDataset(ctx);
    });

    it('satisfies strict schema & all invariants across representative filter matrix', async () => {
      const provider = new PostgresDashboardDataProvider(ctx.roSql, [QA_USER_ID], () => FIXED_NOW);
      const cases = [
        { period: '30d', revisitDays: 7, excludeTest: true },
        { period: '30d', revisitDays: 7, excludeTest: false },
        { period: '7d', revisitDays: 7, excludeTest: true },
        { period: '7d', revisitDays: 14, excludeTest: true },
        { period: '14d', revisitDays: 14, excludeTest: true },
        { period: '90d', revisitDays: 3, excludeTest: true },
        { period: 'all', revisitDays: 1, excludeTest: true },
      ] as const;

      for (const filters of cases) {
        const payload = await provider.getDashboardPayload(filters);
        const parsed = DashboardPayloadSchema.safeParse(payload);
        expect(
          parsed.success,
          `Schema failed for ${JSON.stringify(filters)}: ${!parsed.success ? parsed.error.message : ''}`,
        ).toBe(true);
        expect(
          collectDashboardInvariantViolations(payload),
          `Invariants failed for ${JSON.stringify(filters)}`,
        ).toEqual([]);
      }
    });

    it('computes exact hand-verified metrics, Q1~Q7 rules, QA exclusion, and NULL shop handling', async () => {
      const provider = new PostgresDashboardDataProvider(ctx.roSql, [QA_USER_ID], () => FIXED_NOW);
      const p30 = await provider.getDashboardPayload({
        period: '30d',
        revisitDays: 7,
        excludeTest: true,
      });
      const p30InclQa = await provider.getDashboardPayload({
        period: '30d',
        revisitDays: 7,
        excludeTest: false,
      });
      const p7 = await provider.getDashboardPayload({
        period: '7d',
        revisitDays: 14,
        excludeTest: true,
      });
      const pAll = await provider.getDashboardPayload({
        period: 'all',
        revisitDays: 7,
        excludeTest: true,
      });

      // KPI-01 & QA exclusion
      expect(p30.kpi01.snapshot).toEqual({
        activeCount: 5,
        withdrawnCount: 1,
        totalCount: 6,
        withdrawnSharePct: 16.7,
      });
      expect(p30InclQa.kpi01.snapshot.totalCount).toBe(7);
      expect(p30.kpi01.newPeriod.currentCount).toBe(4); // Users 2,3,4,5 signed up within 11.14..12.13
      expect(p30.kpi01.newPeriod.previousCount).toBe(1); // User 1 signed up 11.10 (in prev 30d: 10.15..11.14)
      expect(p30.kpi01.newPeriod.deltaPct).toBe(300.0);
      expect(pAll.kpi01.newPeriod.previousCount).toBeNull();
      expect(pAll.kpi01.newPeriod.comparisonLabel).toBe('비교 기간 없음');

      // KPI-02: latestCompletedWeek (2026-11-30..12-06) invariant across all periods (Q6)
      expect(p30.kpi02.latestCompletedWeek.weekStart).toBe('2026-11-30');
      expect(p30.kpi02.latestCompletedWeek.totalSavedCards).toBe(1); // User 3 card 3003 on Dec 03
      expect(p30.kpi02.latestCompletedWeek.activeSavers).toBe(1);
      expect(p30.kpi02.activeUserAverage.activeUserBase).toBe(4);
      expect(p30.kpi02.periodAverage.weeklyEquivalentAverage).toBe(3); // 12 × 7 / 30
      expect(p7.kpi02.latestCompletedWeek).toEqual(p30.kpi02.latestCompletedWeek);
      expect(pAll.kpi02.latestCompletedWeek).toEqual(p30.kpi02.latestCompletedWeek);
      expect(p30InclQa.kpi02.latestCompletedWeek.totalSavedCards).toBe(3); // +2 QA cards on Dec 02

      // KPI-03 & F-03 Segments: exact 4-segment breakdown
      expect(p30.kpi03.summary.matureUserCount).toBe(4); // Users 1,2,3,4
      expect(p30.kpi03.summary.returnedUserCount).toBe(3); // Users 1,2,3
      expect(p30.kpi03.summary.returnRatePct).toBe(75.0);
      expect(p7.kpi03.summary.matureUserCount).toBe(0);
      expect(p7.kpi03.summary.returnRatePct).toBeNull();

      const segCounts = Object.fromEntries(
        p30.retention.segments.segments.map((s) => [s.segment, s.userCount]),
      );
      expect(segCounts).toEqual({
        ONE_OFF: 1, // User 4
        SHOPPER: 1, // User 1
        CURATOR: 1, // User 2
        COLLECTOR: 1, // User 3
      });

      // KPI-04: mature cards revisited + Q1 event rule (includes User 6 legacy card revisited Dec 08)
      expect(p30.kpi04.rate.matureCardCount).toBe(10); // Cards 1001..1004, 2001..2002, 3001..3003, 4001
      expect(p30.kpi04.rate.revisitedCardCount).toBe(2); // 1001 (+8d), 2001 (+10d)
      expect(p30.kpi04.totalEvents).toBe(3); // 1001, 2001, AND legacy 6001 revisited on Dec 08!
      expect(p7.kpi04.rate.matureCardCount).toBe(0);
      expect(p7.kpi04.rate.cardRatePct).toBeNull();
      expect(p7.kpi04.totalEvents).toBe(1); // Legacy 6001 event on Dec 08 still counted in 7d event series!

      // KPI-05: median first latency (1440m and 4320m -> 2880m = "2일")
      expect(p30.kpi05.rate.savedCardCount).toBe(12); // Cards 1001..5002 (excludes legacy 6001 & QA 9991..9992)
      expect(p30.kpi05.rate.openedCardCount).toBe(2); // 1001, 1002
      expect(p30.kpi05.firstLatency.medianMinutes).toBe(2880);
      expect(p30.kpi05.firstLatency.formattedLabel).toBe('2일');
      expect(p30.kpi05.weeklyRows.reduce((s, r) => s + r.eventCount, 0)).toBe(3); // Includes legacy 6001 open on Dec 08!

      // HYP-01 Multi-Mall: eligible users in 30d = Users 1 (4 malls), 2 (2 malls), 3 (1 mall), 5 (2 malls) => 4 eligible
      expect(p30.hypotheses.multiMallSummary.eligibleUserCount).toBe(4);
      expect(p30.hypotheses.multiMallSummary.twoPlusUserCount).toBe(3); // Users 1, 2, 5
      expect(p30.hypotheses.multiMallSummary.threePlusUserCount).toBe(1); // User 1 (4 malls)

      // HYP-02 Unsupported Domains: confirms NULL shop cards (1003, 4001, 5001) are NOT dropped and www./m. stripped!
      expect(p30.hypotheses.unsupportedDomains[0]).toEqual({
        rank: 1,
        normalizedHost: '29cm.co.kr',
        savedCards: 3, // Cards 1003, 4001, 5001
        uniqueSavers: 3, // Users 1, 4, 5
      });
      expect(p30.hypotheses.unsupportedDomains[1]).toEqual({
        rank: 2,
        normalizedHost: 'wconcept.co.kr',
        savedCards: 1, // Card 1004
        uniqueSavers: 1, // User 1
      });

      // Two opens on Musinsa, one of them for a card saved before this period.
      expect(p30.hypotheses.mallPerformance).toContainEqual({
        mallGroup: '무신사', savedCards: 6, revisitEvents: 2,
        originalOpenEvents: 2, originalOpenCtrPct: 16.7,
      });
      expect(p30.hypotheses.captureSourceShare).toMatchObject({ clientCount: 8, manualCount: 4 });
      expect(p30.hypotheses.funnel.cardSteps.map((step) => step.count)).toEqual([12, 2, 2, 1]);
      expect(p30.hypotheses.funnel.userSteps.map((step) => step.count)).toEqual([5, 2, 1, 1]);

      // HYP-04 Context Usage (Q2 & Q7)
      expect(p30.hypotheses.contextUsage.memo.cardCount).toBe(3); // Cards 1001, 1004, 2001 (1003 whitespace-only excluded!)
      expect(p30.hypotheses.contextUsage.customTag.userCount).toBe(2); // Users 1 (tag created before 30d!) & 2
      expect(p30.hypotheses.contextUsage.customTag.cardCount).toBe(1); // Card 1001 only (2001 has default tag)
      expect(p30.hypotheses.contextUsage.multiBoard.userCount).toBe(2); // Users 1 (2 boards) & 2 (3 boards)
      expect(p30.hypotheses.contextUsage.multiBoard.cardCount).toBe(2); // Cards 1001 & 2001 each in 2 active boards
    });
  });

  describe('6. Exact time boundaries and repeated events', () => {
    beforeAll(async () => {
      await seedDeterministicDataset(ctx);
      await ctx.adminSql.unsafe(`
        UPDATE ziper.users SET created_at = '2026-11-14T00:00:00+09:00' WHERE id = 2;
        INSERT INTO ziper.product_card_tags (card_id, tag_id, created_at)
          VALUES (1002, 101, '2026-11-15T11:05:00+09:00');
        INSERT INTO ziper.product_board_card (board_id, card_id, created_at)
          VALUES (101, 1002, '2026-11-15T11:01:00+09:00');
        INSERT INTO ziper.user_card_events (user_id, card_id, event_type, viewed_at) VALUES
          (1, 1001, 'OPEN_ORIGINAL_URL', '2026-11-20T10:00:00+09:00'),
          (5, 5001, 'VIEW_DETAIL', '2026-12-17T09:59:59+09:00'),
          (5, 5001, 'VIEW_DETAIL', '2026-12-17T10:00:00+09:00');
      `);
    });

    it('separates adjacent periods, first opens, tag types and initial board links', async () => {
      const provider = new PostgresDashboardDataProvider(ctx.roSql, [QA_USER_ID], () => FIXED_NOW);
      const data = await provider.getDashboardPayload({
        period: '30d', revisitDays: 7, excludeTest: true,
      });
      expect(data.kpi01.newPeriod).toMatchObject({ currentCount: 4, previousCount: 1 });
      expect(data.kpi05.firstLatency.medianMinutes).toBe(2880);
      expect(data.hypotheses.contextUsage.customTag.cardCount).toBe(2);
      // Three custom boards, one new custom tag, two board links strictly after one minute.
      expect(data.retention.actionMix.categories.find((c) => c.category === 'CURATE')?.periodCount)
        .toBe(6);
    });

    it('counts the exact seventh day but not one second earlier in the 14-day window', async () => {
      const atBoundary = new Date('2026-12-17T10:00:00+09:00');
      const read = (now: Date) =>
        new PostgresDashboardDataProvider(ctx.roSql, [QA_USER_ID], () => now)
          .getDashboardPayload({ period: '14d', revisitDays: 7, excludeTest: true });
      const before = await read(new Date(atBoundary.getTime() - 1000));
      const exact = await read(atBoundary);
      expect(before.kpi03.summary.matureUserCount).toBe(0);
      expect(before.kpi04.rate.matureCardCount).toBe(0);
      expect(exact.kpi03.summary).toMatchObject({ matureUserCount: 1, returnedUserCount: 1 });
      expect(exact.kpi04.rate).toMatchObject({ matureCardCount: 1, revisitedCardCount: 1 });
      expect(exact.kpi04.totalEvents).toBe(before.kpi04.totalEvents + 1);
      expect(exact.retention.actionMix.after7dTotalEvents)
        .toBe(before.retention.actionMix.after7dTotalEvents + 1);
    });

    it('avoids double-rounding KPI-02 weeklyEquivalentAverage (15 cards / 30d -> 4, not 3)', async () => {
      // Seed already has 12 cards in 30d window (excludeTest=true); add 3 cards => 15 cards -> 15 * 7 / 30 = 3.5 -> 4
      try {
        await ctx.adminSql.unsafe(`
          INSERT INTO ziper.product_cards (
            id, user_id, product_url, product_title, price, fallback_icon,
            status, shop, metadata_source, is_deleted, deleted_at, created_at
          ) OVERRIDING SYSTEM VALUE VALUES
            (7001, 1, 'https://www.musinsa.com/products/7001', '반올림 검증 1', 10000, 'TOP', 'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-12-01T10:00:00+09:00'),
            (7002, 1, 'https://www.musinsa.com/products/7002', '반올림 검증 2', 10000, 'TOP', 'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-12-01T10:05:00+09:00'),
            (7003, 1, 'https://www.musinsa.com/products/7003', '반올림 검증 3', 10000, 'TOP', 'PLANNED', '무신사', 'CLIENT', FALSE, NULL, '2026-12-01T10:10:00+09:00');
        `);
        const provider = new PostgresDashboardDataProvider(ctx.roSql, [QA_USER_ID], () => FIXED_NOW);
        const data = await provider.getDashboardPayload({
          period: '30d', revisitDays: 7, excludeTest: true,
        });
        expect(data.kpi02.periodAverage.totalSavedCards).toBe(15);
        expect(data.kpi02.periodAverage.weeklyEquivalentAverage).toBe(4);
        expect(collectDashboardInvariantViolations(data)).toEqual([]);
      } finally {
        await ctx.adminSql.unsafe(`DELETE FROM ziper.product_cards WHERE id IN (7001, 7002, 7003)`);
      }
    });
  });
});
