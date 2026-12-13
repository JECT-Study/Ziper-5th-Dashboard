# Ziper PM 지표 대시보드 (`Ziper-5th-Dashboard`)

Ziper 서비스의 PM과 팀원이 별도 백엔드 서버나 SQL 수동 추출 없이, 외부 웹에서 핵심 성장·활용·가설 검증 지표를 실시간에 가깝게 확인할 수 있도록 만든 경량 Next.js 16 (App Router BFF) 대시보드 프로젝트입니다.

## 현재 상태

- **완료**: 1차 기능 PRD([docs/prd.md](docs/prd.md)), 화면 데이터 매핑·지표 경계 확정([docs/ui-data-mapping.md](docs/ui-data-mapping.md)), Halo UI 전체 슬라이스 1~4 및 접근성·PPR 리팩토링, 실제 PostgreSQL Read-Only Provider(`PostgresDashboardDataProvider`), 읽기 전용 계약 API(`GET /api/analytics`, `GET /api/health`), PG17 SQL View 스냅샷·드리프트 변이·PII 차단·시드 E2E 테스트, PR 라이브 API 계약 검증 파이프라인, Vercel Hobby(`icn1`) 배포 설정
- **배포 준비**: `JECT-Study` Public 저장소에 푸시 후 Vercel Hobby 프로젝트 연동(`DATABASE_URL`, `EXCLUDED_USER_IDS` 환경변수 설정) → 추후 `dashboard.ziper.cc` 커스텀 도메인 연결

## 문서 진입점

- [문서 지도 — 작업 전 먼저 읽기](docs/context-map.md)
- [1차 기능 PRD 및 지표 사전](docs/prd.md)
- [화면 데이터 매핑 및 확정 기준](docs/ui-data-mapping.md)
- [BFF 캐시 및 접근 보호 아키텍처](docs/architecture.md)
- [Supabase 읽기 전용 DB 및 비식별 뷰 계약](docs/database.md)
- [에이전트 작업 규칙](AGENTS.md)
- [UI 설계 캔버스](ui.pen)

## 로컬 실행 및 검증

Node.js 22+ (권장 24 LTS)와 npm을 준비합니다.

```sh
cp .env.example .env.local
npm install
npm run typecheck
npm run lint
npm run test:unit
npm run build
npm run dev
```

PostgreSQL 17 SQL View 계약·PII 격리·실데이터 E2E 검증과 라이브 API 계약 검증은 아래와 같이 실행합니다.

```sh
TEST_ADMIN_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/postgres?sslmode=disable" npm run test:db
npm run verify:api -- --base-url=http://127.0.0.1:3000 --expect-source=supabase
```

`.env.local`에는 실제 비밀 값을 커밋하지 마세요. Supabase 읽기 전용 역할과 비식별 뷰 프로비저닝 절차는 [DB 문서](docs/database.md)를 따릅니다.
