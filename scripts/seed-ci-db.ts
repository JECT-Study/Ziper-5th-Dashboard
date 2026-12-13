/**
 * CI 라이브 API 계약 검증용 PG17 시드 스크립트.
 * - ziper 기본 스키마 + db/bootstrap-analytics-ro.sql 을 적용하고,
 *   현재 시각 기준 상대 시점(now() - N days)으로 모든 지표·경계값·PII 미노출 검증용 시드를 적재한다.
 */
import { setupPgContractDb } from '../tests/db/pg-harness';

async function main() {
  const ctx = await setupPgContractDb();
  try {
    await ctx.adminSql.unsafe(`
      INSERT INTO ziper.oauth_users (id, provider, provider_id) OVERRIDING SYSTEM VALUE VALUES
        (1, 'KAKAO', 'ci-kakao-secret-1'),
        (2, 'NAVER', 'ci-naver-secret-2'),
        (3, 'APPLE', 'ci-apple-secret-3');

      INSERT INTO ziper.users (id, email, password_hash, nickname, status, created_at, oauth_connect)
      OVERRIDING SYSTEM VALUE VALUES
        (1, 'ci-shopper@example.com', 'bcrypt$ci1', 'ci_u1', 'ACTIVE',    now() - INTERVAL '40 days', 1),
        (2, 'ci-curator@example.com', 'bcrypt$ci2', 'ci_u2', 'ACTIVE',    now() - INTERVAL '25 days', 2),
        (3, 'ci-collect@example.com', 'bcrypt$ci3', 'ci_u3', 'ACTIVE',    now() - INTERVAL '20 days', 3),
        (4, 'ci-oneoff@example.com',  'bcrypt$ci4', 'ci_u4', 'WITHDRAWN', now() - INTERVAL '18 days', NULL),
        (5, 'ci-recent@example.com',  'bcrypt$ci5', 'ci_u5', 'ACTIVE',    now() - INTERVAL '2 days',  NULL),
        (999, 'qa-secret@ziper.internal', 'bcrypt$qa', 'qa_ci', 'ACTIVE', now() - INTERVAL '10 days', NULL);

      INSERT INTO ziper.product_boards (id, user_id, name, modifiable, is_deleted, deleted_at, created_at)
      OVERRIDING SYSTEM VALUE VALUES
        (101, 1, '기본 보드', FALSE, FALSE, NULL, now() - INTERVAL '40 days'),
        (102, 1, '아우터',    TRUE,  FALSE, NULL, now() - INTERVAL '20 days'),
        (201, 2, '기본 보드', FALSE, FALSE, NULL, now() - INTERVAL '25 days'),
        (202, 2, '출근룩',    TRUE,  FALSE, NULL, now() - INTERVAL '18 days'),
        (203, 2, '비교함',    TRUE,  FALSE, NULL, now() - INTERVAL '15 days');

      INSERT INTO ziper.tags (id, title, is_default, user_id, created_at)
      OVERRIDING SYSTEM VALUE VALUES
        (101, '위시태그', FALSE, 1, now() - INTERVAL '35 days'),
        (102, '할인대기', FALSE, 2, now() - INTERVAL '19 days');

      INSERT INTO ziper.product_cards (
        id, user_id, product_url, product_title, price, memo, fallback_icon,
        status, shop, metadata_source, is_deleted, deleted_at, created_at
      ) OVERRIDING SYSTEM VALUE VALUES
        (1001, 1, 'https://www.musinsa.com/products/1001', 'CI 상품 1', 59000, 'CI 비밀 메모', 'TOP',
          'PURCHASED', '무신사', 'CLIENT', FALSE, NULL, now() - INTERVAL '22 days'),
        (1002, 1, 'https://zigzag.kr/catalog/1002', 'CI 상품 2', 42000, NULL, 'SKIRT',
          'PLANNED', '지그재그', 'CLIENT', FALSE, NULL, now() - INTERVAL '22 days'),
        (1003, 1, 'https://www.29cm.co.kr/item/1003?ref=ci', 'CI 상품 3', 89000, NULL, 'PANTS',
          'PLANNED', NULL, 'MANUAL', FALSE, NULL, now() - INTERVAL '21 days'),
        (2001, 2, 'https://m.a-bly.com/goods/2001', 'CI 상품 4', 31000, '좋음', 'TOP',
          'PLANNED', '에이블리', 'CLIENT', FALSE, NULL, now() - INTERVAL '20 days'),
        (2002, 2, 'https://www.musinsa.com/products/2002', 'CI 상품 5', 64000, NULL, 'PANTS',
          'PLANNED', '무신사', 'CLIENT', FALSE, NULL, now() - INTERVAL '19 days'),
        (3001, 3, 'https://www.musinsa.com/products/3001', 'CI 상품 6', 29000, NULL, 'TOP',
          'PLANNED', '무신사', 'CLIENT', FALSE, NULL, now() - INTERVAL '19 days'),
        (3002, 3, 'https://www.musinsa.com/products/3002', 'CI 상품 7', 39000, NULL, 'TOP',
          'PLANNED', '무신사', 'CLIENT', FALSE, NULL, now() - INTERVAL '8 days'),
        (4001, 4, 'https://m.29cm.co.kr/item/4001', 'CI 상품 8', 51000, NULL, 'TOP',
          'PLANNED', NULL, 'MANUAL', FALSE, NULL, now() - INTERVAL '17 days'),
        (5001, 5, 'https://wconcept.co.kr/item/5001', 'CI 상품 9', 72000, NULL, 'TOP',
          'PLANNED', NULL, 'MANUAL', FALSE, NULL, now() - INTERVAL '1 day'),
        (9991, 999, 'https://qa.internal.local/item/1', 'QA 상품', 1000, 'qa secret', 'TOP',
          'PLANNED', '무신사', 'CLIENT', FALSE, NULL, now() - INTERVAL '9 days');

      INSERT INTO ziper.product_card_tags (card_id, tag_id, created_at) VALUES
        (1001, 101, now() - INTERVAL '22 days');

      INSERT INTO ziper.product_board_card (board_id, card_id, created_at, is_deleted, deleted_at) VALUES
        (101, 1001, now() - INTERVAL '22 days', FALSE, NULL),
        (102, 1001, now() - INTERVAL '20 days', FALSE, NULL),
        (201, 2001, now() - INTERVAL '20 days', FALSE, NULL),
        (202, 2001, now() - INTERVAL '18 days', FALSE, NULL);

      INSERT INTO ziper.user_card_events (user_id, card_id, event_type, viewed_at) VALUES
        (1, 1001, 'OPEN_ORIGINAL_URL', now() - INTERVAL '21 days'),
        (1, 1002, 'OPEN_ORIGINAL_URL', now() - INTERVAL '19 days'),
        (1, 1001, 'VIEW_DETAIL',       now() - INTERVAL '12 days'),
        (2, 2001, 'VIEW_DETAIL',       now() - INTERVAL '10 days');
    `);
    console.log('Seeded CI PostgreSQL 17 database successfully (ro user: ziper_dashboard_ro).');
  } finally {
    await ctx.cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
