-- DBA template: execute using an authorized database administrator (or ziper_migrator-capable owner).
-- Supply dashboard_ro_password as a psql variable securely:
--   psql "$ADMIN_DB_URL" -v dashboard_ro_password='...' -f db/bootstrap-analytics-ro.sql
-- Note: On local Compose where the database name is "ziper" instead of "postgres",
-- adjust the GRANT CONNECT ON DATABASE line accordingly.
-- Do not put real credentials in this file or commit them.

BEGIN;

CREATE ROLE ziper_dashboard_ro
    LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    PASSWORD :'dashboard_ro_password';

ALTER ROLE ziper_dashboard_ro SET default_transaction_read_only = on;
ALTER ROLE ziper_dashboard_ro SET statement_timeout = '5s';

GRANT CONNECT ON DATABASE postgres TO ziper_dashboard_ro;

CREATE SCHEMA IF NOT EXISTS ziper_analytics;
REVOKE ALL ON SCHEMA ziper_analytics FROM PUBLIC;
GRANT USAGE ON SCHEMA ziper_analytics TO ziper_dashboard_ro;

-- 1. 비식별 회원 뷰 (email, password_hash, nickname, provider_id 제외)
CREATE OR REPLACE VIEW ziper_analytics.v_users AS
SELECT
    u.id AS user_id,
    u.status,
    COALESCE(ou.provider, 'EMAIL') AS auth_provider,
    u.created_at
FROM ziper.users u
LEFT JOIN ziper.oauth_users ou
    ON ou.id = u.oauth_connect;

-- 2. 비식별 상품 카드 뷰 (product_title, memo 원문, image_url, product_url 원문 제외)
CREATE OR REPLACE VIEW ziper_analytics.v_product_cards AS
SELECT
    pc.id AS card_id,
    pc.user_id,
    pc.shop,
    NULLIF(
        regexp_replace(
            lower(split_part(split_part(split_part(split_part(pc.product_url, '://', 2), '/', 1), '?', 1), '#', 1)),
            '^(www\.|m\.)',
            ''
        ),
        ''
    ) AS normalized_host,
    CASE
        WHEN pc.shop IN ('무신사', '에이블리', '지그재그') THEN pc.shop
        ELSE NULLIF(
            regexp_replace(
                lower(split_part(split_part(split_part(split_part(pc.product_url, '://', 2), '/', 1), '?', 1), '#', 1)),
                '^(www\.|m\.)',
                ''
            ),
            ''
        )
    END AS mall_key,
    COALESCE(pc.shop IN ('무신사', '에이블리', '지그재그'), FALSE) AS is_supported_mall,
    pc.metadata_source,
    pc.status,
    (pc.memo IS NOT NULL AND btrim(pc.memo) <> '') AS has_memo,
    pc.is_deleted,
    pc.deleted_at,
    pc.created_at
FROM ziper.product_cards pc;

-- 3. 상품 카드 이벤트 뷰
CREATE OR REPLACE VIEW ziper_analytics.v_user_card_events AS
SELECT
    uce.id AS event_id,
    uce.user_id,
    uce.card_id,
    uce.event_type,
    uce.viewed_at
FROM ziper.user_card_events uce;

-- 4. 비식별 보드 뷰 (보드명 제외)
CREATE OR REPLACE VIEW ziper_analytics.v_product_boards AS
SELECT
    pb.id AS board_id,
    pb.user_id,
    pb.modifiable,
    pb.is_deleted,
    pb.deleted_at,
    pb.created_at
FROM ziper.product_boards pb;

-- 5. 보드-상품 연결 뷰
CREATE OR REPLACE VIEW ziper_analytics.v_product_board_cards AS
SELECT
    pbc.id AS link_id,
    pbc.board_id,
    pbc.card_id,
    pbc.created_at,
    pbc.is_deleted,
    pbc.deleted_at
FROM ziper.product_board_card pbc;

-- 6. 비식별 태그 및 카드-태그 연결 뷰 (커스텀 태그 제목 제외)
CREATE OR REPLACE VIEW ziper_analytics.v_tags AS
SELECT
    t.id AS tag_id,
    t.user_id,
    t.is_default,
    t.created_at
FROM ziper.tags t;

CREATE OR REPLACE VIEW ziper_analytics.v_product_card_tags AS
SELECT
    pct.card_id,
    pct.tag_id,
    pct.created_at
FROM ziper.product_card_tags pct;

-- 7. 통합 사용자 유스케이스 활동 뷰 (F-03 Action Map)
CREATE OR REPLACE VIEW ziper_analytics.v_user_actions AS
-- ARCHIVE: 상품 신규 저장
SELECT
    pc.user_id,
    'ARCHIVE'::text AS action_category,
    'SAVE_PRODUCT'::text AS action_type,
    pc.created_at AS action_at
FROM ziper.product_cards pc

UNION ALL

-- EXPLORE: 저장 상품 상세 조회
SELECT
    uce.user_id,
    'EXPLORE'::text AS action_category,
    'VIEW_DETAIL'::text AS action_type,
    uce.viewed_at AS action_at
FROM ziper.user_card_events uce
WHERE uce.event_type = 'VIEW_DETAIL'

UNION ALL

-- SHOPPING: 원본 쇼핑몰 이동
SELECT
    uce.user_id,
    'SHOPPING'::text AS action_category,
    'OPEN_ORIGINAL_URL'::text AS action_type,
    uce.viewed_at AS action_at
FROM ziper.user_card_events uce
WHERE uce.event_type = 'OPEN_ORIGINAL_URL'

UNION ALL

-- CURATE: 커스텀 보드 생성 (기본 보드 제외)
SELECT
    pb.user_id,
    'CURATE'::text AS action_category,
    'CREATE_BOARD'::text AS action_type,
    pb.created_at AS action_at
FROM ziper.product_boards pb
WHERE pb.modifiable = TRUE

UNION ALL

-- CURATE: 커스텀 해시태그 생성
SELECT
    t.user_id,
    'CURATE'::text AS action_category,
    'CREATE_CUSTOM_TAG'::text AS action_type,
    t.created_at AS action_at
FROM ziper.tags t
WHERE t.is_default = FALSE
  AND t.user_id IS NOT NULL

UNION ALL

-- CURATE: 사후 보드 추가·재배치 (최초 등록 직후 1분 이내 연결 제외)
SELECT
    pc.user_id,
    'CURATE'::text AS action_category,
    'ORGANIZE_BOARD_LINK'::text AS action_type,
    pbc.created_at AS action_at
FROM ziper.product_board_card pbc
JOIN ziper.product_cards pc
    ON pc.id = pbc.card_id
WHERE pbc.created_at > pc.created_at + INTERVAL '1 minute'

UNION ALL

-- CURATE: 상품 휴지통 이동
SELECT
    pc.user_id,
    'CURATE'::text AS action_category,
    'REMOVE_OR_TRASH'::text AS action_type,
    pc.deleted_at AS action_at
FROM ziper.product_cards pc
WHERE pc.deleted_at IS NOT NULL

UNION ALL

-- CURATE: 보드에서 상품 제거 / 보드 삭제에 의한 연결 해제
SELECT
    pc.user_id,
    'CURATE'::text AS action_category,
    'REMOVE_OR_TRASH'::text AS action_type,
    pbc.deleted_at AS action_at
FROM ziper.product_board_card pbc
JOIN ziper.product_cards pc
    ON pc.id = pbc.card_id
WHERE pbc.deleted_at IS NOT NULL

UNION ALL

-- REDISCOVERY: 방치 상품 재발견 스와이프 (서버 API 오픈 시 자동 수집)
SELECT
    uce.user_id,
    'REDISCOVERY'::text AS action_category,
    uce.event_type::text AS action_type,
    uce.viewed_at AS action_at
FROM ziper.user_card_events uce
WHERE uce.event_type IN ('REDISCOVERY_KEEP', 'REDISCOVERY_PURCHASE', 'REDISCOVERY_DELETE');

-- ziper_dashboard_ro는 ziper 원본 스키마가 아니라 ziper_analytics 비식별 뷰만 조회한다.
GRANT SELECT ON ALL TABLES IN SCHEMA ziper_analytics TO ziper_dashboard_ro;

COMMIT;
