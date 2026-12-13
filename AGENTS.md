# 에이전트 작업 규칙

작업 전 [문서 지도](docs/context-map.md)를 먼저 읽고 변경 대상과 연결된 문서·코드를 확인합니다. 코드·스키마·캐시 정책·지표 정의를 바꾸면 같은 변경에서 문서를 동기화합니다. 장기적인 구조·캐시·DB 권한·접근 제어 결정은 `docs/adr/`에 기록하고 문서 지도에 연결합니다.

## 금지 사항과 경계

- 비밀 값, 실제 DB 연결 문자열(`DATABASE_URL`), 비밀번호, CA 인증서 원문을 출력하거나 커밋하지 않습니다.
- 별도 백엔드 서버를 구성하지 않습니다. 모든 PostgreSQL 조회는 Next.js 서버(BFF) 계층에서만 실행하며, DB 클라이언트와 환경변수 모듈은 반드시 `import 'server-only'`로 보호해 Client Component 유입을 컴파일 타임에 차단합니다.
- 운영 앱 런타임 계정(`ziper_app`)을 재사용하지 않습니다. 반드시 전용 읽기 전용 역할(`ziper_dashboard_ro`)과 `ziper_analytics` 비식별 뷰만 조회합니다.
- 개인정보(PII: `email`, `password_hash`, `nickname`, `sessions`, `auth_codes`, `oauth_signup_tickets`, `memo` 원문 등)를 조회·응답·로그·화면에 노출하지 않습니다.
- 조회 파라미터는 `src/lib/filters.ts`의 허용 화이트리스트(`period`, `revisitDays`, `excludeTest`)만 수용합니다. 임의 날짜 범위나 비제한 파라미터로 캐시 키 폭발이나 풀 스캔을 유발하지 않습니다.
- 무인증 공개 상태에서 누구나 즉시 캐시를 비우는 엔드포인트(`updateTag` 직접 노출)를 열지 않습니다.
- `Ziper-5th-Server`의 업무 DB에 쓰기(DML/DDL)를 시도하지 않으며, 구현하지 않은 지표나 검증하지 않은 빌드 결과를 완료로 기록하지 않습니다.
- UI 시각 설계 원본은 루트의 [ui.pen](ui.pen)으로 관리합니다. PRD의 기능·데이터 계약을 먼저 맞춘 뒤 UI를 구현합니다.

## 검증 명령

변경 후 아래 명령이 모두 통과하는지 확인합니다.

```sh
npm run typecheck
npm run lint
npm run test:unit
npm run build
```

SQL View·DB 쿼리 변경 시 PostgreSQL 17에서 아래 계약 검증도 통과해야 합니다.

```sh
TEST_ADMIN_DATABASE_URL="..." npm run test:db
npm run verify:api -- --base-url=http://127.0.0.1:3415 --expect-source=supabase
```
