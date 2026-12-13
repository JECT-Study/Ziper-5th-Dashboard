# 아키텍처 및 BFF 캐시 전략

## 1. 전체 구조

별도의 백엔드 서버(Spring/Express 컨테이너 등)를 구축·운영하지 않고, **Next.js 16 App Router 자체가 BFF(Backend For Frontend)** 역할을 수행한다. 브라우저는 집계된 결과만 받으며, PostgreSQL 연결은 오직 서버 측(`server-only`)에서만 실행된다.

```mermaid
flowchart LR
    PM["PM / 팀원 브라우저"] -->|HTTPS| Next["Next.js 16 App Router (BFF / Vercel)"]
    Next -->|"'use cache' + cacheLife (1~3분)"| Cache["Next.js Data Cache (최대 40개 고정 키)"]
    Next -->|"TLS + Read-Only SQL (postgres.js)"| Pooler["Supabase Session Pooler (5432)"]
    Pooler -->|"ROLE: ziper_dashboard_ro (timeout 5s)"| Views["ziper_analytics 비식별 뷰"]
    Views --> DB[("ziper 운영 스키마")]
```

## 2. Next.js 16 BFF 강한 캐시 전략

### 2.1 고정 캐시 키 화이트리스트
무인증 공개 환경에서 임의 쿼리 파라미터로 캐시를 우회해 운영 DB를 과부하시키는 공격을 원천 차단한다. 모든 조회 파라미터는 `src/lib/filters.ts`의 `zod` 스키마를 통과한 화이트리스트 값만 허용한다.

- `period`: `'7d' | '14d' | '30d' | '90d' | 'all'` (5종)
- `revisitDays`: `1 | 3 | 7 | 14` (4종)
- `excludeTest`: `true | false` (2종)
- **총 가능한 캐시 키 수**: `5 × 4 × 2 = 40개` 상한 고정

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

## 4. 의존성 관리 원칙

- 1차 스캐폴딩 단계에서는 UI/차트 라이브러리 없이 핵심 실행 의존성(`next`, `react`, `react-dom`, `postgres`, `zod`, `server-only`)만 유지한다.
- UI 프레임워크(Tailwind, shadcn/ui 등)와 차트 라이브러리(Recharts 등)는 [ui.pen](../ui.pen) 설계 확정 후 목적에 맞게 선택해 추가한다.
