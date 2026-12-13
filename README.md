# Ziper PM 지표 대시보드 (`Ziper-5th-Dashboard`)

Ziper 서비스의 PM과 팀원이 별도 백엔드 서버나 SQL 수동 추출 없이, 외부 웹에서 핵심 성장·활용·가설 검증 지표를 실시간에 가깝게 확인할 수 있도록 만든 경량 Next.js 16 (App Router BFF) 대시보드 프로젝트입니다.

## 현재 상태

- **완료**: 1차 기능 PRD([docs/prd.md](docs/prd.md)), 계층적 문서 체계([docs/context-map.md](docs/context-map.md)), Supabase 읽기 전용 DBA 템플릿([db/bootstrap-analytics-ro.sql](db/bootstrap-analytics-ro.sql)), 최소 핵심 의존성 기반 Next.js 16 스캐폴딩, 빈 UI 설계 캔버스([ui.pen](ui.pen))
- **예정**: `docs/prd.md` 기반 UI 설계(`ui.pen` 확정 및 UI/차트 라이브러리 선정) → 읽기 전용 SQL 쿼리 및 대시보드 화면 구현

## 문서 진입점

- [문서 지도 — 작업 전 먼저 읽기](docs/context-map.md)
- [1차 기능 PRD 및 지표 사전](docs/prd.md)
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
npm run build
npm run dev
```

`.env.local`에는 실제 비밀 값을 커밋하지 마세요. Supabase 읽기 전용 역할과 비식별 뷰 프로비저닝 절차는 [DB 문서](docs/database.md)를 따릅니다.
