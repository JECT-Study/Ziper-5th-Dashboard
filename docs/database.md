# 데이터베이스 연결 및 최소 권한 계약

## 1. 운영 DB 및 연결 정책

- **대상 DB**: `Ziper-5th-Server`의 Supabase PostgreSQL (PostgreSQL 17 계열)
- **연결 경로**: Supabase **Session Pooler (포트 5432)** 또는 IPv6 도달 가능 시 Direct 연결 + TLS 검증(`sslmode=verify-full`)
- **드라이버**: `postgres` (`postgres.js`) — 서버리스 환경에서 커넥션 풀 상한을 작게(`max: 3`~`5`) 제한한다.
- **절대 금지**:
  - `Ziper-5th-Server`의 런타임 계정(`ziper_app`) 또는 마이그레이션 계정(`ziper_migrator`)을 대시보드에서 재사용하지 않는다.
  - `ziper` 또는 `ziper_analytics` 스키마를 Supabase Data API(PostgREST)에 공개하지 않는다.

## 2. 전용 Read-Only 역할 및 비식별 뷰 (`ziper_analytics`)

DBA는 [bootstrap-analytics-ro.sql](../db/bootstrap-analytics-ro.sql) 템플릿을 검토한 뒤 비밀번호를 `psql` 변수(`dashboard_ro_password`)로 전달해 실행한다.

### 역할 제약 (`ziper_dashboard_ro`)
- `LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`
- `default_transaction_read_only = on` (쓰기 원천 차단)
- `statement_timeout = '5s'` (무거운 집계 쿼리로 인한 운영 DB 영향 방지)
- `ziper` 스키마의 원본 테이블에 직접 접근 권한을 주지 않고, 오직 `ziper_analytics` 스키마의 **비식별 `VIEW`** 에만 `SELECT` 권한을 부여한다.

### PII 원천 차단 목록 (뷰에서 제외)
- `ziper.users`: `email`, `password_hash`, `nickname`
- `ziper.oauth_users`: `provider_id`
- `ziper.sessions`, `ziper.auth_codes`, `ziper.email_verification_failures`, `ziper.email_login_failures`, `ziper.oauth_signup_tickets` 전체
- `ziper.product_cards`: `product_title`, `memo` 원문 (`has_memo` boolean만 노출), `image_url`, `shared_url`, `product_url` 원문 (정규화된 `mall_key`와 호스트 도메인만 노출)

## 3. `Ziper-5th-Server` 스키마 의존 계약

본 대시보드의 뷰는 `Ziper-5th-Server`의 `V1`~`V13` 마이그레이션 중 아래 컬럼에만 의존한다. 서버에서 아래 컬럼을 삭제·이름 변경하거나 `event_type`/`status` 값을 바꾸면 이 문서와 [bootstrap-analytics-ro.sql](../db/bootstrap-analytics-ro.sql)을 함께 갱신해야 한다.

| 비식별 뷰 (`ziper_analytics`) | 원천 테이블 (`ziper`) | 참조 컬럼 | 용도 |
| --- | --- | --- | --- |
| `v_users` | `users`, `oauth_users` | `users.id`, `status`, `created_at`, `oauth_connect`, `oauth_users.provider` | `KPI-01` 누적/신규 가입자, 채널 분포 |
| `v_product_cards` | `product_cards` | `id`, `user_id`, `shop`, `product_url`(호스트 추출용), `metadata_source`, `status`, `is_deleted`, `deleted_at`, `created_at`, `memo`(유무 boolean) | `KPI-02`, `KPI-04`, `KPI-05`, `HYP-01`~`HYP-04` |
| `v_user_card_events` | `user_card_events` | `id`, `user_id`, `card_id`, `event_type`, `viewed_at` | `KPI-04`, `KPI-05`, `F-03`, `HYP-03` |
| `v_product_boards` | `product_boards` | `id`, `user_id`, `modifiable`, `is_deleted`, `deleted_at`, `created_at` | `F-03` 큐레이션 액션, `HYP-04` 다중 보드 |
| `v_product_board_cards` | `product_board_card` | `id`, `board_id`, `card_id`, `created_at`, `is_deleted`, `deleted_at` | `F-03` 보드 재배치/제거, `HYP-04` 다중 보드 연결 |
| `v_tags` & `v_product_card_tags` | `tags`, `product_card_tags` | `tags.id`, `is_default`, `user_id`, `created_at`, `product_card_tags.card_id`, `tag_id` | `F-03` 커스텀 태그 생성, `HYP-04` 맥락 보존 |
| `v_user_actions` | 위 뷰 통합 (`UNION ALL`) | `user_id`, `action_category`, `action_type`, `action_at` | `KPI-03` 7일+ 활성 재방문, `F-03` Action Mix & 행동 유형 세그먼트 |

## 4. 로컬 개발 검증

운영 Supabase 프로젝트 생성 전에는 `Ziper-5th-Server`의 로컬 Compose PostgreSQL(17.6)에 `bootstrap-analytics-ro.sql`을 적용해 동일한 `ziper_dashboard_ro` 권한으로 쿼리를 검증한다.
