# agy 세션 돌연변이 테스트 결과 · 2026-12-14

agy 워크스루의 15개 커밋(`e7e42aa`~`35c6752`)을 기준으로 집계, 데이터 계약, 조회 API, 화면 동작에서 54개 변이를 골랐다. 단위·DB 테스트의 감지율은 **12/54(22.2%)에서 54/54(100%)**로 높아졌다. 변경 전 코드에서 아래 결함도 별도로 재현했다. 이번 변경은 테스트와 보고서에 한정한다.

## 원본에서 재현한 결함

| 우선순위 | 재현 조건 | 기대 결과 | 실제 결과와 원인 |
| --- | --- | --- | --- |
| 높음 | 일회용 PG17에서 전용 테스트 역할의 `statement_timeout`을 0으로 변경하고 새 연결로 헬스 체크 및 API 검증 실행 | [DB 계약](database.md)의 5초 제한과 달라 HTTP 503, API 검증 실패 | HTTP 200, `status=ok`, API 13/13 통과. [헬스 판정](../src/lib/analytics/postgres-provider.ts#L1591)과 [검증기](../scripts/verify-api-contract.ts#L148)가 제한 시간을 표시만 한다. 별도 연결에서 30초도 정상으로 판정했다. |
| 높음 | 2026-12-13 14:32 KST 기준 30일 동안 1명이 카드 15건을 저장한 뒤 KPI-02 조회 | [Q6](ui-data-mapping.md) 기준 15 × 7 ÷ 30 = 3.5를 정수로 반올림해 4건 | 3건. [표시용 주 수](../src/lib/analytics/postgres-provider.ts#L986)를 4.29로 먼저 반올림한 뒤 [다시 나눴다](../src/lib/analytics/postgres-provider.ts#L1350). [Mock](../src/lib/analytics/mock-provider.ts#L718)도 2,480건에서 579건 대신 578건을 반환했다. 두 응답 모두 불변식 위반 0건으로 판정됐다. |
| 보통 | 일회용 PG17에서 `v_tags` 뷰 하나만 제거하고 헬스 체크 실행 | 오류, 정상 뷰 7/8개 | 오류 상태는 맞지만 6/8개로 표시된다. [검증 개수 계산](../src/lib/analytics/postgres-provider.ts#L1605)에서 이미 빠진 뷰를 조회 실패로 한 번 더 차감한다. |
| 보통 | [조회 API](../src/app/api/analytics/route.ts#L23)에 `period=7d&period=365d`, `revisitDays=1&revisitDays=8`, `excludeTest=true&excludeTest=invalid`를 각각 전달 | [ADR 0004](adr/0004-vercel-hobby-hosting-and-sql-view-contract-pipeline.md)의 잘못된 값 차단 규칙에 따라 400 | 세 요청 모두 200. 첫 값만 검사한다. `period=365d` 단독은 400이다. 중복을 전부 거부할지는 별도 정책 결정이 필요하다. |
| 낮음 | [Mock](../src/lib/analytics/mock-provider.ts#L551) 기본 응답의 집계 시각 2026-12-13 14:32 KST에서 직전 완료 ISO 주 확인 | 11월 30일 월요일~12월 6일 일요일 | 12월 1일 화요일~7일 월요일. PostgreSQL 시드에서는 올바른 주를 반환했다. |

### 결함 조치 내역 (PR `fix/mutation-findings-and-tests`)

위 5건 모두 수정하고 회귀 테스트를 추가했다.
1. `statement_timeout` 강제: [view-contract.ts](../src/lib/analytics/view-contract.ts)에 `parsePgStatementTimeoutMs` · `isStatementTimeoutWithinContract`(> 0 && <= 5s)를 추가해 [postgres-provider.ts](../src/lib/analytics/postgres-provider.ts)(`/api/health`)와 [verify-api-contract.ts](../scripts/verify-api-contract.ts) 모두 0 또는 5초 초과 시 실패(`HTTP 503`)하도록 수정.
2. `KPI-02` 이중 반올림 제거: [postgres-provider.ts](../src/lib/analytics/postgres-provider.ts)·[mock-provider.ts](../src/lib/analytics/mock-provider.ts)에서 `Math.round((totalSaved * 7) / spanDays)`로 직접 계산하고 [invariants.ts](../src/lib/analytics/invariants.ts) 불변식 검증 추가.
3. `verifiedCount` 이중 차감 수정: [view-contract.ts](../src/lib/analytics/view-contract.ts)의 `verifiedViews` 집합을 기준으로 누락 뷰는 프로브 중복 차감에서 제외해 1개 뷰 누락 시 정확히 `7/8`을 반환.
4. 중복 쿼리 파라미터 차단: [route.ts](../src/app/api/analytics/route.ts)에서 `searchParams.getAll(key).length > 1`이면 `HTTP 400` 반환, [verify-api-contract.ts](../scripts/verify-api-contract.ts) 부정 프로브 추가.
5. Mock ISO 주간 정렬: [mock-provider.ts](../src/lib/analytics/mock-provider.ts)의 기준 시각 `2026-12-13`(일)에 맞춰 직전 완료 주를 `2026-11-30`(`11.30–12.06`)으로 통일.

## 검증 범위와 재현 방법

- 원본과 보강본 모두 같은 애플리케이션 코드, SQL, 고정 시각과 일회용 PostgreSQL 17.6 데이터베이스를 사용했다. 원본 단위 11개·DB 10개, 보강 후 단위 27개·DB 14개가 변이 없이 통과했다.
- 아래 표에서 한 번에 한 행만 별도 복사본에 적용하고 테스트 실행 후 원복했다. 01~27은 `npm run test:db`, 28~40은 단위와 DB 모두, 41~54는 `npm run test:unit` 대상이다. **DB 테스트는 스키마를 초기화하므로 전용 일회용 DB에서만 실행한다.**
- 테스트 단언이 실패하면 감지, 통과하면 생존으로 집계했다. 13번은 처음에 SQL 형변환 오류를 낸 잘못된 변이를 폐기하고, 표에 적힌 유효한 SQL로 두 테스트 세트를 다시 측정했다.
- 정상 설정에서 로컬 프로덕션 서버와 PG17 시드로 `npm run verify:api -- --base-url=http://127.0.0.1:3415 --expect-source=supabase` 13개 검사를 통과했다. 추가로 40가지 필터 조합의 HTTP 200, 필터 반환값, 직전 완료 주 고정, 재조회 경과일 변경 시 KPI-04 외 지표 불변을 확인했다.
- HTTP 검증은 변이별 점수에 합산하지 않았다. 27번은 부트스트랩 SQL 자체를 바꾸는 경우라 DB 테스트가 감지했다. 실행 중인 DB의 설정 변경을 헬스 체크가 놓치는 문제는 위 표에서 따로 다뤘다.
- 이 점수는 아래 54가지 변이에 한정한다. UI는 URL 상태와 정적 렌더링을 검증했다. 실제 브라우저 조작, 배포 환경, 운영 DB, GitHub Actions 실행은 범위에 포함하지 않았다.

| 테스트 대상 | 변이 수 | 기존 감지 | 보강 후 감지 |
| --- | ---: | ---: | ---: |
| PostgreSQL 집계, 헬스 체크, SQL 뷰 | 27 | 8 | 27 |
| 뷰 계약 비교, 불변식, 스키마, KST | 13 | 3 | 13 |
| 화면 상태, 수치 표시, API 라우트, UI | 14 | 1 | 14 |

## 변이별 기록

줄 번호는 `35c6752` 기준이다. 한 식이 여러 번 나오면 링크의 한 곳만 변경했다.

| 번호 | 위치 | 원래 식 → 변이 | 기존 | 보강 후 |
| --- | --- | --- | --- | --- |
| 01 | [postgres-provider.ts L178](../src/lib/analytics/postgres-provider.ts#L178) | `filters.excludeTest &&` → `!filters.excludeTest &&` | 감지 | 감지 |
| 02 | [postgres-provider.ts L242](../src/lib/analytics/postgres-provider.ts#L242) | `created_at < ${periodStartIso}::timestamptz  ) AS previous_new` → `created_at <= ${periodStartIso}::timestamptz  ) AS previous_new` | 생존 | 감지 |
| 03 | [postgres-provider.ts L1355](../src/lib/analytics/postgres-provider.ts#L1355) | `activeUserBase: activeBeforeThisWeek` → `activeUserBase: activeCount` | 생존 | 감지 |
| 04 | [postgres-provider.ts L314](../src/lib/analytics/postgres-provider.ts#L314) | `created_at >= ${lastWeekStartIso}` → `created_at >= ${thisWeekStartIso}` | 감지 | 감지 |
| 05 | [postgres-provider.ts L1350](../src/lib/analytics/postgres-provider.ts#L1350) | `Math.round(totalSavedInPeriod / equivalentWeeks)` → `Math.floor(totalSavedInPeriod / equivalentWeeks)` | 생존 | 감지 |
| 06 | [postgres-provider.ts L378](../src/lib/analytics/postgres-provider.ts#L378) | `first_saved_at <= ${nowIso}` → `first_saved_at < ${nowIso}` | 생존 | 감지 |
| 07 | [postgres-provider.ts L384](../src/lib/analytics/postgres-provider.ts#L384) | `ua.action_at >= mc.first_saved_at` → `ua.action_at > mc.first_saved_at` | 생존 | 감지 |
| 08 | [postgres-provider.ts L491](../src/lib/analytics/postgres-provider.ts#L491) | `uce.viewed_at >= pc.created_at + (` → `uce.viewed_at > pc.created_at + (` | 생존 | 감지 |
| 09 | [postgres-provider.ts L495](../src/lib/analytics/postgres-provider.ts#L495) | `pc.created_at <= ${nowIso}::timestamptz - (` → `pc.created_at < ${nowIso}::timestamptz - (` | 생존 | 감지 |
| 10 | [postgres-provider.ts L517](../src/lib/analytics/postgres-provider.ts#L517) | `OR uce.viewed_at >= ${periodStartIso}` → `OR pc.created_at >= ${periodStartIso}` | 감지 | 감지 |
| 11 | [postgres-provider.ts L546](../src/lib/analytics/postgres-provider.ts#L546) | `MIN(uce.viewed_at)` → `MAX(uce.viewed_at)` | 생존 | 감지 |
| 12 | [postgres-provider.ts L603](../src/lib/analytics/postgres-provider.ts#L603) | `ua.action_at >= fs.first_saved_at` → `ua.action_at > fs.first_saved_at` | 생존 | 감지 |
| 13 | [postgres-provider.ts L609](../src/lib/analytics/postgres-provider.ts#L609) | `OR ua.action_at >= ${periodStartIso}::timestamptz` → `OR TRUE` | 생존 | 감지 |
| 14 | [postgres-provider.ts L623](../src/lib/analytics/postgres-provider.ts#L623) | `HAVING COUNT(*) >= 2` → `HAVING COUNT(*) > 2` | 감지 | 감지 |
| 15 | [postgres-provider.ts L1257](../src/lib/analytics/postgres-provider.ts#L1257) | `revisitEvents: ev?.revisitEvents ?? 0` → `revisitEvents: 0` | 생존 | 감지 |
| 16 | [postgres-provider.ts L1259](../src/lib/analytics/postgres-provider.ts#L1259) | `originalOpenCtrPct: pct(openedCards, savedCards)` → `originalOpenCtrPct: pct(ev?.originalOpenEvents ?? 0, savedCards)` | 생존 | 감지 |
| 17 | [postgres-provider.ts L681](../src/lib/analytics/postgres-provider.ts#L681) | `metadata_source = 'CLIENT'` → `metadata_source = 'MANUAL'` | 생존 | 감지 |
| 18 | [postgres-provider.ts L700](../src/lib/analytics/postgres-provider.ts#L700) | `AND NOT COALESCE(is_supported_mall, FALSE)` → `AND NOT COALESCE(is_supported_mall, FALSE) AND metadata_source = 'CLIENT'` | 감지 | 감지 |
| 19 | [postgres-provider.ts L1303](../src/lib/analytics/postgres-provider.ts#L1303) | `const cardPurchased = toInt(fCard?.purchased_cards)` → `const cardPurchased = cardOpened` | 생존 | 감지 |
| 20 | [postgres-provider.ts L1308](../src/lib/analytics/postgres-provider.ts#L1308) | `const userOpened = toInt(fUser?.opened_users)` → `const userOpened = userViewed` | 생존 | 감지 |
| 21 | [postgres-provider.ts L812](../src/lib/analytics/postgres-provider.ts#L812) | `WHERE t.is_default = FALSE` → `WHERE t.is_default = TRUE` | 생존 | 감지 |
| 22 | [postgres-provider.ts L824](../src/lib/analytics/postgres-provider.ts#L824) | `HAVING COUNT(DISTINCT pbc.board_id) >= 2` → `HAVING COUNT(DISTINCT pbc.board_id) > 2` | 감지 | 감지 |
| 23 | [postgres-provider.ts L1591](../src/lib/analytics/postgres-provider.ts#L1591) | `schemaContractValid && readOnlyEnforced` → `schemaContractValid` | 생존 | 감지 |
| 24 | [postgres-provider.ts L1590](../src/lib/analytics/postgres-provider.ts#L1590) | `diff.valid && probeFailures.length === 0` → `diff.valid` | 생존 | 감지 |
| 25 | [bootstrap-analytics-ro.sql L62](../db/bootstrap-analytics-ro.sql#L62) | `btrim(pc.memo)` → `pc.memo` | 감지 | 감지 |
| 26 | [bootstrap-analytics-ro.sql L182](../db/bootstrap-analytics-ro.sql#L182) | `pbc.created_at > pc.created_at + INTERVAL '1 minute'` → `pbc.created_at >= pc.created_at + INTERVAL '1 minute'` | 생존 | 감지 |
| 27 | [bootstrap-analytics-ro.sql L15](../db/bootstrap-analytics-ro.sql#L15) | `statement_timeout = '5s'` → `statement_timeout = '0'` | 감지 | 감지 |
| 28 | [view-contract.ts L221](../src/lib/analytics/view-contract.ts#L221) | `act.ordinal_position !== exp.position` → `false` | 생존 | 감지 |
| 29 | [view-contract.ts L242](../src/lib/analytics/view-contract.ts#L242) | `missingViews.length === 0 &&` → `true &&` | 생존 | 감지 |
| 30 | [invariants.ts L57](../src/lib/analytics/invariants.ts#L57) | 배열 원소별 `scanPiiLeaks` 재귀 호출 → `return;` | 생존 | 감지 |
| 31 | [invariants.ts L77](../src/lib/analytics/invariants.ts#L77) | `values[i] <= values[i - 1]` → `values[i] < values[i - 1]` | 생존 | 감지 |
| 32 | [invariants.ts L355](../src/lib/analytics/invariants.ts#L355) | `cat.after7dCount <= cat.periodCount` → `true` | 생존 | 감지 |
| 33 | [invariants.ts L150](../src/lib/analytics/invariants.ts#L150) | `newPeriod.previousCount === null &&` → `true &&` | 생존 | 감지 |
| 34 | [invariants.ts L274](../src/lib/analytics/invariants.ts#L274) | `revisitRate.cardRatePct === null &&` → `true &&` | 생존 | 감지 |
| 35 | [schema.ts L11](../src/lib/analytics/schema.ts#L11) | `int().min(0)` → `int().min(-1)` | 생존 | 감지 |
| 36 | [schema.ts L13](../src/lib/analytics/schema.ts#L13) | `max(100)` → `max(101)` | 감지 | 감지 |
| 37 | [kst.ts L7](../src/lib/analytics/kst.ts#L7) | `9 * 60 * 60` → `8 * 60 * 60` | 감지 | 감지 |
| 38 | [kst.ts L75](../src/lib/analytics/kst.ts#L75) | `if (sy === ey)` → `if (true)` | 생존 | 감지 |
| 39 | [kst.ts L91](../src/lib/analytics/kst.ts#L91) | `i <= days` → `i < days` | 생존 | 감지 |
| 40 | [kst.ts L103](../src/lib/analytics/kst.ts#L103) | `current <= lastWeek` → `current < lastWeek` | 감지 | 감지 |
| 41 | [filter-params.ts L153](../src/lib/filter-params.ts#L153) | `params.set('tab', view.tab)` → `params.set('tab', 'overview')` | 생존 | 감지 |
| 42 | [filter-params.ts L168](../src/lib/filter-params.ts#L168) | `params.set('bucket', view.bucket)` → `params.set('bucket', 'week')` | 생존 | 감지 |
| 43 | [filter-params.ts L96](../src/lib/filter-params.ts#L96) | `excludeRaw === 'false'` → `excludeRaw === 'no'` | 생존 | 감지 |
| 44 | [filter-params.ts L80](../src/lib/filter-params.ts#L80) | `? (raw as T) : fallback` → `? (raw as T) : (raw as T)` | 생존 | 감지 |
| 45 | [format.ts L6](../src/lib/format.ts#L6) | `value === null \|\| Number.isNaN(value)` → `!value \|\| Number.isNaN(value)` | 생존 | 감지 |
| 46 | [format.ts L59](../src/lib/format.ts#L59) | `Math.ceil(peak / step)` → `Math.floor(peak / step)` | 감지 | 감지 |
| 47 | [route.ts L27](../src/app/api/analytics/route.ts#L27) | `!ALLOWED_QUERY_KEYS.has(key)` → `false` | 생존 | 감지 |
| 48 | [route.ts L47](../src/app/api/analytics/route.ts#L47) | `/^\d+$/.test(rawRevisit)` → `true` | 생존 | 감지 |
| 49 | [route.ts L62](../src/app/api/analytics/route.ts#L62) | `excludeTest = false` → `excludeTest = true` | 생존 | 감지 |
| 50 | [route.ts L122](../src/app/api/analytics/route.ts#L122) | `status: 503` → `status: 200` | 생존 | 감지 |
| 51 | [route.ts L15](../src/app/api/health/route.ts#L15) | `? 200 : 503` → `? 200 : 200` | 생존 | 감지 |
| 52 | [WishlistFunnelPanel.tsx L38](../src/components/hypotheses/WishlistFunnelPanel.tsx#L38) | `isCard ? data.cardSteps : data.userSteps` → `data.cardSteps` | 생존 | 감지 |
| 53 | [WishlistFunnelPanel.tsx L39](../src/components/hypotheses/WishlistFunnelPanel.tsx#L39) | `isCard ? '개' : '명'` → `isCard ? '명' : '개'` | 생존 | 감지 |
| 54 | [OverviewTab.tsx L52](../src/components/overview/OverviewTab.tsx#L52) | `view.selectedKpi === 'KPI-03'` → `view.selectedKpi === 'KPI-02'` | 생존 | 감지 |
