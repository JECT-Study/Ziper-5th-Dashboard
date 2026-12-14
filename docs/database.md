# 데이터베이스 연결 및 최소 권한 계약

## 1. 운영 DB 및 연결 정책

- **대상 DB**: `Ziper-5th-Server`의 Supabase PostgreSQL (PostgreSQL 17 계열)
- **연결 경로**: 서버리스(Vercel) 환경에서는 **Supabase Transaction Pooler (포트 6543)** + TLS 검증(`sslmode=verify-full` + `DATABASE_SSL_ROOT_CERT_BASE64`)을 표준으로 사용한다. Supabase Free 티어의 Session Pooler(포트 5432)는 전체 DB 공용 `pool_size=15` 한도가 있어 운영 API 서버(`Ziper-5th-Server`)와 경합 시 `EMAXCONNSESSION`이 발생할 수 있다.
- **드라이버**: `postgres` (`postgres.js`) — Transaction Pooler 호환 및 서버리스 freeze/thaw 좀비 소켓 방지를 위해 캐시 미스·헬스 체크 시 호출 단위로 `max: 1`, `fetch_types: false`, `prepare: false` 클라이언트를 열고 종료 시 즉시 `sql.end()`로 닫는다. 모든 쿼리는 세션 상태(`SET TimeZone` 등) 없이 명시적 `AT TIME ZONE 'Asia/Seoul'`을 사용한다.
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

## 4. 로컬·CI SQL View 계약 검증

- 운영 Supabase 프로젝트 연결 시 CA 인증서는 파일 경로(`DATABASE_SSL_ROOT_CERT`) 또는 Vercel 환경변수용 Base64 PEM(`DATABASE_SSL_ROOT_CERT_BASE64`)으로 주입한다.
- `v_product_cards.is_supported_mall`은 `shop IS NULL`인 수기 저장 카드가 3치 논리(`NULL`)로 누락되지 않도록 `COALESCE(pc.shop IN (...), FALSE)`로 고정하며, `normalized_host`는 쿼리 스트링(`?`)과 프래그먼트(`#`)를 제거한 소문자 호스트만 노출한다.
- 로컬 Docker 또는 GitHub Actions PostgreSQL 17.6에서 `npm run test:db`를 실행하면 8개 뷰 컬럼·순서·`udt_name` 스냅샷(`src/lib/analytics/view-contract.ts`), SQL View 변경 변이 즉시 실패 테스트, `ziper_dashboard_ro` PII 차단(`42501`/`25006`), 빈 DB 및 결정적 시드 집계를 자동 검증한다. `ZIPER_SERVER_MIGRATIONS_DIR`을 지정하면 `Ziper-5th-Server`의 실제 Flyway 마이그레이션(`V1`~최신)을 직접 적용해 스키마 정합성을 교차 검증할 수 있다.
