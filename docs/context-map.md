# 문서 지도

에이전트와 작업자는 작업 시작 시 이 문서를 먼저 읽습니다. 표에서 변경 대상 문서를 확인하고 실제 코드·템플릿과 대조합니다. 지표 정의, 캐시 전략, DB 권한 또는 UI 계약이 바뀌면 같은 변경에서 해당 문서를 갱신합니다.

## 핵심 문서 계층

| 문서 | 역할 | 변경 계기와 수정 방향 |
| --- | --- | --- |
| [README](../README.md) | 프로젝트 목적·진행 상태·실행 진입점 | 구현 단계·의존성·로컬 실행 명령 변경 시 반영 |
| [AGENTS](../AGENTS.md) | 작업 경계·보안 금지 사항·검증 명령 | 보안·캐시·문서 동기화 규칙 변경 시 반영 |
| [PRD](prd.md) | 제품 목적·핵심 가설·지표 사전·논리 IA | KPI 정의·분모·유스케이스 분류·가설 지표·조회 필터 변경 시 반영 |
| [아키텍처](architecture.md) | Next.js 16 BFF·캐시 전략·프론트엔드 스택·접근 보호 | 캐시 TTL·허용 파라미터 키·헤더·UI 스택·인증 도입 변경 시 반영 |
| [데이터베이스](database.md) | Supabase Read-Only 연결·권한·비식별 뷰 | `Ziper-5th-Server` 스키마 변경 또는 `ziper_analytics` 뷰 수정 시 반영 |
| [화면 데이터 매핑](ui-data-mapping.md) | `ui.pen` 프레임별 27개 데이터 모델·링크·확정 집계 규칙(`Q1`~`Q9`, `NAV-01`~`05`) | 모델 정의·기간 경계·빈 상태·인터랙션 전환 규칙 변경 시 반영 |

## 설계·인프라 원본 파일

| 파일 | 역할 | 연결 문서 |
| --- | --- | --- |
| [ui.pen](../ui.pen) | Pencil 기반 대시보드 UI 설계 원본과 프레임별 데이터 모델 매핑 | [PRD §5 논리 IA](prd.md#5-후속-ui-설계를-위한-논리적-정보-구조ia-및-데이터-형태-매핑), [화면 데이터 매핑](ui-data-mapping.md) |
| [bootstrap-analytics-ro.sql](../db/bootstrap-analytics-ro.sql) | Supabase DBA 실행용 읽기 전용 역할·비식별 뷰 템플릿 | [데이터베이스](database.md) |
| [vercel.json](../vercel.json) | Vercel Hobby 서울(`icn1`) 단일 리전 배포 설정 | [아키텍처](architecture.md), [ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md) |
| [verify-api-contract.ts](../scripts/verify-api-contract.ts) | PR CI 및 Vercel Preview 대상 라이브 HTTP API·SQL View 계약 검증 스크립트 | [ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md) |
| [ci-contract.yml](../.github/workflows/ci-contract.yml) · [preview-api-contract.yml](../.github/workflows/preview-api-contract.yml) · [vercel-cli-deploy.yml](../.github/workflows/vercel-cli-deploy.yml) | PG17 SQL View 계약 테스트, PR 리뷰 자동 API 검증 및 조직 승인 전 임시 Vercel CLI 배포(단일 파일 제거로 네이티브 전환) | [ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md), [deploy-runbook.md](deploy-runbook.md) |
| [deploy-runbook.md](deploy-runbook.md) | Vercel Hobby 연결, Supabase `ziper_dashboard_ro` 프로비저닝 및 `dashboard.ziper.cc` 전환 절차 | [아키텍처](architecture.md), [데이터베이스](database.md), [ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md) |

## 검증 기록

- [2026-12-14 돌연변이 테스트](mutation-testing-2026-12-14.md) — `35c6752` 기준 원본 결함 재현 조건과 54개 변이별 테스트 보강 전후 결과

## 결정 이력 (ADR)

장기적인 아키텍처·캐시·DB 권한·접근 제어 결정은 `docs/adr/`에 배경·결정·대안·영향을 기록하고 이 목록에 연결합니다.

- [0001 별도 백엔드 없는 Next.js 16 BFF 캐시와 Read-Only DB 조회](adr/0001-bff-cache-and-readonly-db.md)
- [0002 프론트엔드 스택(Tailwind·Recharts), 지표 경계 및 URL 상태 분리](adr/0002-frontend-stack-and-metric-semantics.md)
- [0003 UI 전용 상태의 클라이언트 전환, zod 번들 분리 및 PPR 정적 셸 확장](adr/0003-client-view-state-and-ppr-shell.md)
- [0004 Vercel Hobby 무료 호스팅, 읽기 전용 API 계약 및 SQL View 변경 즉시 감지 파이프라인](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md)
