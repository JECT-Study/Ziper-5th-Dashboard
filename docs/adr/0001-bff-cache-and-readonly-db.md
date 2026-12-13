# 0001 별도 백엔드 없는 Next.js 16 BFF 캐시와 Read-Only DB 조회

- 상태: 승인됨
- 날짜: 2026-12-13

## 배경

Ziper PM들이 외부 웹 환경에서 핵심 성장·지속 활용·통합 위시리스트 가설 검증 지표를 실시간에 가깝게 확인할 수 있는 대시보드가 필요하다. 다만 소규모 팀 환경에서 별도의 백엔드 API 서버나 BI 컨테이너(Metabase 등)를 추가로 호스팅·운영하는 부담을 피하고 싶으며, 동시에 운영 Supabase PostgreSQL에 대한 보안(PII 비노출)과 가용성(쿼리 과부하 방지)은 보장해야 한다.

## 결정

1. **단일 풀스택 서버리스 웹앱 (Next.js 16 App Router BFF)**: 별도 백엔드 서버를 두지 않고, 단일 Next.js 프로젝트의 서버 계층(`server-only`)에서 `postgres.js`로 Supabase PostgreSQL에 직접 집계 쿼리를 실행한다.
2. **전용 Read-Only 역할과 비식별 뷰 경계**: `ziper_app`을 재사용하지 않고 `ziper_dashboard_ro`(`default_transaction_read_only = on`, `statement_timeout = '5s'`)를 분리해 `ziper_analytics` 스키마의 PII 제거 뷰에만 `SELECT`를 허용한다.
3. **고정 캐시 키 화이트리스트 + 강한 BFF 캐시 (안 B)**: 1차에서는 별도 로그인 없이 즉시 열람하되, 허용 조회 파라미터 조합을 최대 40개 키(`period` 5 × `revisitDays` 4 × `excludeTest` 2)로 고정하고 Next.js 16 `'use cache'` + `cacheLife`(1~3분 TTL) + `robots: noindex, nofollow`로 운영 DB 부하와 검색 노출을 차단한다. 무인증 강제 캐시 삭제(`updateTag`) 엔드포인트는 열지 않는다.

## 대안

- **브라우저 SPA + Supabase Data API 직접 호출**: `Ziper-5th-Server` 정책상 `ziper` 스키마는 Data API에 공개하지 않으며, 클라이언트 자격 노출 및 PII 유출 위험이 커서 기각했다.
- **별도 백엔드(Spring/Express) 또는 Metabase OSS 컨테이너 운영**: 별도 서버·컨테이너 유지 관리 부담이 생겨 "별도 서버 없이 경량 웹앱으로 운영"이라는 요구와 맞지 않아 기각했다.
- **공유 패스코드 / Google OAuth 인증 선적용 (안 A)**: 내부 지표 비공개 측면에서는 유리하지만 1차는 비식별 집계 지표만 다루고 진입 마찰을 최소화하기로 결정했다. 필요 시 Next.js `proxy.ts`/`middleware.ts` 1개 파일 추가로 무중단 전환 가능하다.

## 영향과 한계

- **가용성과 기밀성의 분리**: BFF 강한 캐시는 운영 DB 과부하(가용성)를 효과적으로 방어하지만, URL을 알고 있는 외부인의 집계 지표 열람(기밀성) 자체를 막지는 못한다.
- **실시간성 상한**: 캐시 TTL(1~3분)만큼의 지연이 존재하므로, 화면에 항상 `generatedAt (KST)`를 노출해 실시간 근사치임을 명확히 한다.
- **스키마 결합**: `Ziper-5th-Server`가 `docs/database.md`에 명시된 원천 컬럼을 변경할 경우 `ziper_analytics` 뷰와 대시보드 쿼리를 함께 동기화해야 한다.
