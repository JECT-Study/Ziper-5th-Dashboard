# 아키텍처 및 BFF 캐시 전략

## 1. 전체 구조

별도의 백엔드 서버(Spring/Express 컨테이너 등)를 구축·운영하지 않고, **Next.js 16 App Router 자체가 BFF(Backend For Frontend)** 역할을 수행한다. 브라우저는 집계된 결과만 받으며, PostgreSQL 연결은 오직 서버 측(`server-only`)에서만 실행된다.

```mermaid
flowchart LR
    PM["PM / 팀원 브라우저"] -->|HTTPS| Next["Next.js 16 App Router (BFF / Vercel)"]
    Next -->|"'use cache' + cacheLife (1~3분)"| Cache["Next.js Data Cache (최대 40개 고정 키)"]
    Next -->|"TLS + Read-Only SQL (postgres.js, prepare:false)"| Pooler["Supabase Transaction Pooler (6543)"]
    Pooler -->|"ROLE: ziper_dashboard_ro (timeout 5s)"| Views["ziper_analytics 비식별 뷰"]
    Views --> DB[("ziper 운영 스키마")]
```

## 2. Next.js 16 BFF 강한 캐시 전략

### 2.1 고정 캐시 키 화이트리스트 및 읽기 전용 API
무인증 공개 환경에서 임의 쿼리 파라미터로 캐시를 우회해 운영 DB를 과부하시키는 공격을 원천 차단한다. 모든 조회 파라미터는 `src/lib/filter-params.ts`의 화이트리스트 값만 허용한다.

- `period`: `'7d' | '14d' | '30d' | '90d' | 'all'` (5종)
- `revisitDays`: `1 | 3 | 7 | 14` (4종)
- `excludeTest`: `true | false` (2종)
- **총 가능한 캐시 키 수**: `5 × 4 × 2 = 40개` 상한 고정
- **읽기 전용 계약 API ([ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md))**:
  - `GET /api/analytics`: 동일한 40개 캐시 키(`getCachedDashboardPayload`)를 재사용하며, 허용 목록 외 파라미터나 잘못된 값은 **HTTP 400**, 쓰기 메서드는 **HTTP 405**로 차단한다.
  - `GET /api/health`: 캐시를 우회(`no-store`)해 DB 연결·`default_transaction_read_only = on`·8개 `ziper_analytics.v_*` 뷰 컬럼/타입 스냅샷·`SELECT 1` 프로브를 검사하며, 드리프트 발견 시 **HTTP 503**을 반환한다.
- **UI 전용 URL 상태 분리 ([ADR 0003](adr/0003-client-view-state-and-ppr-shell.md))**: `tab`, `selectedKpi`, `bucket`, `funnelBasis`는 `DashboardViewContext`가 `window.history.replaceState()`로 클라이언트에서만 URL을 동기화해 RSC 서버 왕복 없이 즉시 전환한다. `period`, `revisitDays`, `excludeTest` 3개 전역 필터만 `router.replace()`로 서버 데이터를 재요청하며, BFF 캐시 키 40개 상한은 그대로 유지한다.
- **PPR 정적 셸 및 번들 경계**: `AppHeader`(로고·제목·릴리스 배지)는 `<Suspense>` 바깥 정적 HTML로 프리렌더하고 `FreshnessBadgeSlot`과 본문만 스트리밍한다. 클라이언트 공용 파라미터 파서(`src/lib/filter-params.ts`)는 `zod`를 포함하지 않아 클라이언트 번들 크기를 최소화한다(CI에서 클라이언트 청크 `zod` 0건을 자동 검증한다).

### 2.2 Cache Components (`'use cache'` + `cacheLife` + `cacheTag`)
- `next.config.ts`에서 `cacheComponents: true`와 `partialPrefetching: true`를 함께 활성화한다.
- 모든 DB 집계 함수는 서버 전용 모듈에 두고 `'use cache'` 지시어와 짧은 TTL(`cacheLife({ stale: 60, revalidate: 180, expire: 600 })`) 및 `cacheTag('dashboard-metrics')`를 적용한다.
- 동시 다발적인 페이지 방문이나 새로고침이 발생해도 BFF 캐시가 흡수하므로, 운영 DB에는 캐시 키당 최소 3분 간격으로만 쿼리가 전달된다.

### 2.3 무인증 환경의 새로고침 가드레일
- 누구나 호출할 수 있는 즉시 캐시 파기(`updateTag`) 엔드포인트는 노출하지 않는다.
- 기본 신선도는 **1~3분 BFF TTL 자동 갱신**으로 충족하며, 화면에 `generatedAt (KST)`를 항상 표시한다.
- 추후 수동 강제 갱신이 꼭 필요할 경우에만 서버 측 쿨다운 또는 별도 내부 토큰으로 보호된 `revalidateTag('dashboard-metrics', 'max')`를 추가한다.

## 3. 접근 보호 및 검색 노출 차단

1. **검색엔진 차단**: 루트 메타데이터(`robots: { index: false, follow: false }`)와 `next.config.ts` 전역 응답 헤더(`X-Robots-Tag: noindex, nofollow`)를 이중 적용한다.
2. **컴파일 타임 서버 경계**: DB 클라이언트와 환경변수 파서는 `import 'server-only'`를 선언해 실수로 Client Component에 번들되는 것을 빌드 단계에서 차단한다.
3. **사후 인증 확장성**: 1차는 비식별 집계 지표 + 무인증 + 강한 BFF 캐시(안 B)로 시작하되, 추후 팀 외부 비공개 요구가 생기면 Next.js `proxy.ts`/`middleware.ts` 1개 파일 추가로 공유 패스코드 또는 접근 제어(Vercel Password Protection / Cloudflare Access)를 무중단으로 얹을 수 있다.

## 4. 프론트엔드 스택, 2단계 데이터 어댑터 및 호스팅·계약 검증

- **UI·차트 스택**: `Tailwind CSS v4` + `Recharts` + `lucide-react` ([ADR 0002](adr/0002-frontend-stack-and-metric-semantics.md)). [ui.pen](../ui.pen)의 Halo 라이트 테마 색상·타이포그래피·간격 토큰을 `src/app/globals.css` CSS 변수로 이식해 일관성을 유지한다.
- **2단계 데이터 어댑터 분리**:
  - 모든 화면 컴포넌트는 `src/lib/analytics/types.ts`의 27개 논리 모델 TypeScript 계약(`DashboardPayload`)만 소비한다.
  - **Mock 어댑터 (`src/lib/analytics/mock-provider.ts`)**: `DASHBOARD_DATA_SOURCE=mock` 또는 `DATABASE_URL` 미설정 시 필터와 `Q1`~`Q8` 규칙을 반영한 결정론적 시뮬레이션 데이터를 제공한다.
  - **실데이터 어댑터 (`src/lib/analytics/postgres-provider.ts`)**: `DATABASE_URL` 설정 시 `postgres.js` + `ziper_dashboard_ro`로 8개 `ziper_analytics` 비식별 뷰를 직접 집계하고 런타임 `DashboardPayloadSchema` (`zod` `strictObject`) 검증을 통과한 결과만 반환한다.
- **호스팅 및 PR 계약 파이프라인 ([ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md))**:
  - `JECT-Study` Public GitHub 저장소를 **Vercel Hobby** (`vercel.json` 서울 단일 리전 `icn1`)에 무료 상시 배포(`*.vercel.app` → 추후 `dashboard.ziper.cc` CNAME 연결)한다.
  - 매 PR마다 GitHub Actions에서 PG17 SQL View 스냅샷·변이 테스트·PII 차단·시드 E2E 및 라이브 HTTP API 계약 검증(`scripts/verify-api-contract.ts`)을 실행하고 결과를 PR 코멘트로 자동 게시한다. Vercel Preview 배포 완료 시에도 실제 Preview URL을 대상으로 동일한 라이브 API 검증을 수행한다.
