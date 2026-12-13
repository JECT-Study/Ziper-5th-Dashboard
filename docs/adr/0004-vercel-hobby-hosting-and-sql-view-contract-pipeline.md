# ADR 0004: Vercel Hobby 무료 호스팅, 읽기 전용 API 계약 및 SQL View 변경 즉시 감지 파이프라인

- **상태**: 채택됨
- **날짜**: 2026-12-14

## 배경

1. Ziper PM 대시보드를 **무료 상시 호스팅**으로 외부에서 바로 확인할 수 있어야 한다. 도메인(`ziper.cc`) 소유권 확보 전에는 플랫폼 기본 도메인으로 먼저 운영하고, 추후 `dashboard.ziper.cc` 커스텀 도메인을 코드 변경 없이 연결할 계획이다.
2. 대시보드 저장소는 `JECT-Study` GitHub Organization 하위에 둔다.
3. 대시보드는 별도 백엔드 없이 `Ziper-5th-Server`의 PostgreSQL `ziper_analytics.v_*` 비식별 뷰 8개를 직접 읽는다. 따라서 서버 스키마나 SQL View 컬럼·타입이 변경되었을 때 **테스트와 PR 리뷰 파이프라인에서 즉시 실패하고 원인을 명확히 식별**할 수 있어야 한다.

## 결정

### 1. 무료 상시 호스팅: Vercel Hobby (`icn1` 서울 단일 리전)
- [vercel.json](../../vercel.json)에서 `"regions": ["icn1"]`을 지정해 Supabase 서울 리전(`ap-northeast-2`)과 동일 리전에서 서버리스 BFF 함수를 실행한다.
- Next.js 16의 `cacheComponents`, `partialPrefetching`, `'use cache'` 및 `postgres.js` 직접 연결을 어댑터 손실 없이 100% 네이티브로 활용한다.
- **GitHub Organization 제약 반영**: Vercel Hobby 무료 플랜은 **Public GitHub Organization 저장소**의 네이티브 Git 연동·Preview·Production 배포를 공식 지원한다. 저장소가 Private이어야 하는 제약이 생기면 Public 전환 또는 Cloudflare Workers(`@opennextjs/cloudflare` + Hyperdrive) 전환을 재검토한다.
- 초기에는 `*.vercel.app` 기본 도메인으로 배포하고, `ziper.cc` DNS 권한이 확보되면 Vercel 프로젝트에 `dashboard.ziper.cc` CNAME만 연결한다.

### 2. 실제 PostgreSQL Provider 및 읽기 전용 계약 API 추가
- `src/lib/analytics/postgres-provider.ts` (`PostgresDashboardDataProvider`)를 구현해 8개 `ziper_analytics.v_*` 뷰만 조회한다. `DASHBOARD_DATA_SOURCE=mock` 또는 `DATABASE_URL` 미설정 시 `MockDashboardDataProvider`로 안전하게 동작하며, `DATABASE_URL`이 설정되면 자동으로 `supabase` 모드로 전환된다.
- 읽기 전용 BFF API 2개를 추가한다.
  - `GET /api/analytics`: 페이지와 동일한 40키 `'use cache'`(`getCachedDashboardPayload`)를 재사용한다. 허용된 3개 키(`period`, `revisitDays`, `excludeTest`) 외의 파라미터나 잘못된 값은 **HTTP 400**으로 차단하고, 쓰기 메서드는 **HTTP 405**로 차단한다.
  - `GET /api/health`: 캐시를 우회(`Cache-Control: no-store`)해 DB 연결, `default_transaction_read_only = on`, `statement_timeout`, `information_schema.columns` 8개 뷰 컬럼·순서·타입 1:1 계약(`src/lib/analytics/view-contract.ts`), PII 컬럼 부재, 8개 뷰 `SELECT 1 ... LIMIT 1` 프로브를 검사한다. 하나라도 어긋나면 **HTTP 503**을 반환한다.

### 3. 2계층 SQL View 변경 즉시 감지 & PR Live API 계약 검증 파이프라인
- **Layer 1 (PG17 DB 계약 테스트, `npm run test:db`)**: GitHub Actions의 `postgres:17.6` 서비스 컨테이너에서 `db/test/ziper-base-schema.sql`(또는 실제 `Ziper-5th-Server` Flyway 디렉터리) + `db/bootstrap-analytics-ro.sql`을 적용한 뒤 아래를 검증한다.
  1. 8개 뷰의 컬럼명·순서·PostgreSQL `udt_name` 스냅샷 1:1 일치
  2. 실제 SQL View 변형(컬럼 삭제·타입 변경·`email` PII 컬럼 추가) 시 계약과 `/api/health`가 즉시 실패하는지 증명하는 변이 테스트
  3. `ziper_dashboard_ro` 역할의 원본 `ziper.*` 12개 테이블 `SELECT` 거부(`42501`) 및 쓰기 차단(`25006`)
  4. 빈 DB(`Q8` null 안전성) 및 결정적 시드 데이터(`Q1`~`Q7`, QA 제외, `shop IS NULL` 처리) 정확도 검증
- **Layer 2 (PR Live API 계약 검증 파이프라인, `npm run verify:api`)**:
  - [.github/workflows/ci-contract.yml](../../.github/workflows/ci-contract.yml): 매 PR마다 PG17 시드 DB에 `ziper_dashboard_ro`로 연결된 프로덕션 `next start`를 기동하고, [verify-api-contract.ts](../../scripts/verify-api-contract.ts)로 `/api/health`, `/api/analytics` 대표 6개 필터 매트릭스, 4개 부정 보안 프로브(`400`/`405`), SSR `/`를 직접 HTTP 호출해 `DashboardPayloadSchema` (`zod` `strictObject`)·`Q1`~`Q8` 불변식·PII 유출 0건·`X-Robots-Tag`를 검증하고 결과를 PR 코멘트로 게시한다.
  - [.github/workflows/preview-api-contract.yml](../../.github/workflows/preview-api-contract.yml): Vercel Preview 배포 완료(`deployment_status`) 시 실제 Preview URL에 동일한 `verify-api-contract.ts`를 호출해 **실제 연결된 운영/스테이징 DB의 SQL View 드리프트**까지 PR 리뷰 시점에 자동 보고한다.

## 대안과 트레이드오프

- **Cloudflare Pages (`@cloudflare/next-on-pages`)**: 공식 deprecated 상태이며 Next.js 16 App Router를 지원하지 않아 제외했다.
- **Cloudflare Workers (`@opennextjs/cloudflare` + Hyperdrive)**: 상업적 무료 티어와 Private GitHub Org 지원이 강점이나, 무료 플랜 CPU 10ms / 3MB gzip 번들 제한 및 Next.js 16 `cacheComponents` 호환 검증 비용이 있어 `JECT-Study` Public 저장소 + 비상업 스터디 대시보드 조건에서는 Vercel Hobby가 더 적합하다고 판단했다. 추후 Private Org 또는 상업 전환 필요 시 재검토한다.

## 영향

- `src/lib/analytics/schema.ts`, `view-contract.ts`, `invariants.ts`가 BFF 런타임, 단위 테스트, PG17 DB 테스트, PR Live API 검증 스크립트의 단일 계약 출처가 된다.
- 클라이언트 번들에는 `zod`와 `postgres`가 유입되지 않음을 CI(`ci-contract.yml`)에서 자동 감시한다.
- 서버 스키마 또는 `ziper_analytics` 뷰가 변경되면 `db/bootstrap-analytics-ro.sql`, `src/lib/analytics/view-contract.ts`, `docs/database.md`를 같은 PR에서 동기화해야 CI가 통과한다.
