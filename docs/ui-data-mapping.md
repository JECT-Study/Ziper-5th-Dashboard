# 화면 프레임과 데이터 모델 매핑

[ui.pen](../ui.pen)의 안2 Halo 시안에서 데이터를 표시하는 카드, 차트, 표, 요약 영역에 매핑 정보를 저장한다. 화면에 보이는 예시 수치와 툴팁 문구는 데이터 모델의 식별자로 쓰지 않는다. 매핑은 [PRD §3](prd.md#3-기능-요구사항-및-지표-사전-functional-specification)과 [읽기 전용 뷰 계약](database.md#3-ziper-5th-server-스키마-의존-계약)을 가리키며, 실제 집계 쿼리나 BFF 응답 타입을 구현한 것은 아니다.

## 저장 형식

각 프레임 또는 컴포넌트 인스턴스의 `.pen` `context` 필드에 아래와 같은 JSON 문자열을 저장한다. 현재 편집기는 임의 `metadata` 객체를 저장하지 않아, 읽고 다시 저장할 수 있는 `context`를 메타데이터 저장 위치로 사용한다. 공통 컴포넌트 정의가 아닌 개별 인스턴스에 기록한다. 장식, 빈 여백, 반복 데이터 행에는 별도 모델을 지정하지 않는다.

| 항목 | 의미 |
| --- | --- |
| `type`, `version` | 데이터 바인딩은 `ziper.analytics.binding`, 화면 상태는 `ziper.analytics.screen`. 현재 버전은 `1`. |
| `description` | 해당 프레임이 무엇을 표시하는지 설명한다. 화면 제목이나 컴포넌트 이름이 바뀌어도 설명은 제목에 종속되지 않는다. |
| `models[].key` | 논리 집계 결과의 안정적인 식별자. 물리 테이블명, API 필드명, 캐시 키가 아니다. 한 패널이 서로 다른 집계 결과를 표시하면 모델을 여러 개 적는다. |
| `models[].prd`, `grain`, `description` | 지표 정의 ID, 결과 한 행의 단위, 집계 대상·분모·시간 기준·중복 처리 규칙. 표가 아닌 차트나 카드에도 집계 단위는 유지된다. |
| `models[].sourceViews`, `sourceKind` | BFF가 참조할 수 있는 `ziper_analytics` 비식별 뷰. 집계 시각은 DB 모델이 아니므로 `sourceViews: []`, `sourceKind: "bff-response"`로 구분한다. |
| `models[].filters`, `decisionRefs` | 지표에 관련된 기존 조회 필터와 아래 미확정 항목 ID. 해석이 미확정된 필터는 연결만 표시하고 계산 규칙을 확정하지 않는다. |
| `presentation` | 예시 화면에서 선택된 `revisitDays`, `basis`, `bucket` 등. 새 서버 조회 파라미터나 캐시 키를 추가하지 않는다. |
| `emptyState` | 수치 대신 안내 문구를 표시할 조건과 문구. `when.measure`는 논리 측정값 이름이며 BFF 응답 필드명을 정하는 항목은 아니다. |

### 에이전트가 같은 모델인지 판단하는 방법

1. `context`를 JSON으로 읽고 `type`과 `version`을 확인한다. 파일을 직접 읽을 때 Halo `ref`의 슬롯은 `descendants` 아래의 `children`에도 들어 있으므로 그 하위까지 탐색한다.
2. `models[].key`가 같으면 같은 논리 집계 모델이다. 예를 들어 `product-revisit.rate`는 7일 카드와 14일 카드에서 공유한다. 반면 반복 이벤트 건수를 표시하는 `product-revisit.events`는 같은 뷰를 사용해도 행 단위와 중복 기준이 달라 별도 모델이다.
3. 같은 모델이라도 같은 **값**은 아니다. 실제 바인딩 전 집계 단위(`card`/`user`), 날짜 버킷, 조회 기간, 경과일, 테스트 제외 조건이 같은지 확인한다. 상품별·사람별 퍼널은 `wishlist.funnel`을 공유하지만 `basis`가 달라 분모나 건수를 섞어 쓰지 않는다.
4. `decisionRefs`가 붙은 범위는 아래 결정이 나기 전까지 예시 숫자나 화면 라벨로 추정하지 않는다. `sourceViews`는 허용된 조회 근거일 뿐이며, 권한이나 스키마 계약을 변경하지 않는다.

## 화면 전환 메타데이터

클릭, 키보드 또는 포인터로 실행하는 컨트롤의 `context` JSON에 `link`를 둔다. `link.description`은 실행 결과를 설명하고 기존 `description`, `models`, `presentation`은 유지한다. 배너와 바로가기 카드 안에 버튼처럼 보이는 요소가 있으면 부모 동작을 가리키며, 별도 클릭 동작이나 초점 지점을 만들지 않는다.

| `link.action` | 동작 |
| --- | --- |
| `open-tab` | `target.screenKey`로 탭을 바꾼다. 이미 선택한 탭이면 상태를 유지한다. |
| `replace-panel` | 해당 탭을 유지하고 `target.panelKey`의 상세 패널만 보여 준다. |
| `set-state` | `state`의 값을 바꾸거나 `toggle`의 값을 전환한다. 조회 필터, 차트 표시 단위, 퍼널 기준은 별도 화면으로 이동하지 않는다. |
| `open-dialog` / `close-dialog` | `target.dialogKey`의 모달을 현재 화면에 연다. 닫을 때는 `returnTo: "opener"`를 따라 실제로 열었던 화면과 컨트롤로 돌아간다. 모달 뒤의 컨트롤은 활성화하지 않는다. |
| `show-tooltip` | `target.tooltipNodeId`의 집계 기준 툴팁을 포인터 또는 키보드 초점으로 연다. 본문은 `tooltipContent`에 보존한다. 화면과 선택값은 유지한다. |
| `delegate` | `target.controlId`에 기록된 부모 동작을 따른다. `focusStop: false`이면 별도로 초점을 받지 않는다. |
| `pending` | 연결이 확정되지 않았다. `decisionRef`를 확인하고 임의로 화면을 연결하지 않는다. |

- `link.trigger`의 `activate`는 클릭 또는 키보드 실행, `escape`는 Esc를 뜻한다. `['hover', 'focus']`는 포인터를 올리거나 키보드 초점을 맞추는 두 동작을 뜻한다. `preserve`에 나열한 조회 조건은 전환 전후에 유지한다.
- 대상의 `navigationTarget`은 `screenKey`, `panelKey`, `dialogKey`의 논리적 의미를 정의한다. `link.preview`의 `screenId`와 `nodeId`는 참고할 캔버스 위치다. 상세 상태 시트는 실제 페이지가 아니며, `preview.exampleState`는 실제 전환의 필터를 덮어쓰지 않는다.
- `NAV-01` 확정: 개요의 `KPI-03` 카드를 누르면 개요 탭을 유지한 채 하단 상세 슬롯에 `7일+ 활성 재방문 추이` 패널만 표시한다. `sharedPanelKey: "kpi-03.retention-trend"`로 지속 활용 상세 화면의 동일 패널을 재사용한다. 지속 활용 탭은 해당 패널과 함께 행동 비교 및 사용자 유형을 보여 준다.
- `NAV-02` 확정 (모달 닫기): `core-hypothesis-rationale`, `dashboard-release-history` 두 모달은 `닫기` 버튼, `Esc`, **바깥 딤 영역 클릭** 세 경로 모두로 닫으며, 닫힘 시 `returnTo: "opener"`에 따라 열었던 컨트롤로 초점을 복귀한다.
- `NAV-03` 확정 (`revisitDays` 비-개요 탭 처리): `재조회 경과일` 필터는 `개요` 탭에서만 활성화하고, `지속 활용`·`가설 검증` 탭에서는 레이아웃 일관성을 유지하되 `disabled` 상태와 안내 툴팁(*"개요 탭의 상품 재조회 지표에만 적용됩니다"*)을 표시한다.
- `NAV-04` 확정 (패널 로컬 상태 유지): `tab`, `selectedKpi`, `bucket`, `funnelBasis`를 URL 쿼리에 동기화해 탭 이동이나 전역 필터 변경 후에도 유지한다. 단, BFF 데이터 캐시 키는 전역 필터 3종(`period`, `revisitDays`, `excludeTest`, 최대 40개 키) 상한을 유지한다.
- `NAV-05` 확정 (표시 단위 토글): `일별/주별(bucket)` 전환 토글은 `KPI-01` 상세에만 제공하고, `KPI-04`·`KPI-05` 상세는 주별(`week`) 고정으로 표시한다.

이 메타데이터는 구현 명세다. 클릭 동작이나 브라우저 URL을 직접 연결하지 않는다.

## 확정한 기준

- **`Q1` · 조회 기간(`period`) 적용 기준 및 미성숙 모수 처리**:
  - **성숙 비율 지표**(`KPI-03` `retention.summary`·`retention.first-save-week`, `KPI-04` `product-revisit.rate`, `F-03` `action-segment.by-type`): 저장 시점(`first_saved_at` 또는 `card.created_at`)에 `period`를 적용하고 성숙 조건(`7일` 또는 `N일` 경과)을 충족한 대상만 분모로 센다. `period = 7d`나 `period <= revisitDays`처럼 성숙 모수가 `0`인 조합은 `0.0%` 대신 `—`와 안내 문구를 표시한다.
  - **이벤트 건수·추이**(`KPI-04` `product-revisit.events`, `KPI-05` `original-open.series`, `HYP-02` `mall.performance`의 재조회·원본 이동 건수): 이벤트 발생 시각(`viewed_at`)이 `period` 안인 모든 활동을 집계한다(기간 이전 저장 상품의 기간 내 활동 포함).
  - **비율·퍼널 지표**(`KPI-05` `original-open.rate`, `HYP-02` `mall.performance`의 원본 이동률, `HYP-03` `wishlist.funnel`): 분자 > 분모(100% 초과)를 방지하기 위해 선택 기간 내 저장 상품(또는 고유 저장자)을 공통 분모로 유지한다.
- **`Q2` · 태그와 보드 활용률 (`HYP-04`)**: 선택 기간에 한 번 이상 상품을 저장한 고유 사용자가 분모다. `context.custom-tag` 사용자 비율은 선택 기간 저장자 중 본인 커스텀 태그(`is_default = FALSE`)를 1개 이상 **보유**한 사용자(과거 생성 포함)로 집계한다. `context.multi-board` 사용자 비율은 기본 보드를 포함해 활성 보드가 2개 이상(= 커스텀 활성 보드 1개 이상)인 사용자로 집계한다.
- **`Q3` · 미지원 도메인 순위**: 입력 방식과 무관하게 선택 기간 내 미지원 쇼핑몰의 저장 건수를 모두 집계한다.
- **`Q4` · 활성 가입자 추이**: 현재 활성 가입자만 대상으로 각 버킷 종료 시점까지 가입한 사람을 누적한다. 당시 활성 가입자 수로 표기하지 않는다. 주간 저장의 활성 가입자당 수치도 이 기준을 쓴다.
- **`Q5` · 행동 비중 비교(`F-03` `action-mix.by-category`)**: 두 비교 집단 모두 선택 `period`의 `action_at` 기준으로 통일한다(`선택 기간 전체` vs `선택 기간 중 첫 저장 7일 이후 행동`).
- **`Q6` · `KPI-01` 전체 기간 비교 및 `KPI-02` 주간 경계**:
  - `KPI-01` `signup.new-period`에서 `period = all`이면 `비교 기간 없음`(증감률 `%` 생략)으로 표시한다.
  - `KPI-02` 대표값('최근 완료 주' 및 '현재 활성 가입자당')은 `period`와 무관하게 항상 **직전 완료 ISO 주(지난주 월~일)** 를 고정 스냅샷으로 표시하고, 주별 추이 표와 기간 내 주간 평균만 `period`를 따른다.
  - `KPI-02` `save.period-average`는 일부 주 과소평가를 막기 위해 **7일 환산 주간 평균**(`선택 기간 총 저장 건수 ÷ (조회 일수 / 7)`)으로 계산한다(`all`은 첫 저장일~집계일 일수 기준).
- **`Q7` · 보드 개수 기준 구분 (`F-03` vs `HYP-04`)**: `HYP-04` 다중 보드는 기능 채택률(`활성 보드 ≥ 2개`, 커스텀 보드 1개+), `F-03` 큐레이션·비교형은 적극 분류 유저(`직접 만든 커스텀 활성 보드 ≥ 2개` + 재조회 ≥ 1회)로 의도적 구분을 유지한다.
- **`Q8` · 공통 빈 상태 규칙**: `HYP-04`뿐 아니라 모든 패널에서 분모가 `0`인 비율·평균 지표는 `0.0%` 대신 `—`와 상황별 안내 문구를 표시하고, 차트·표도 빈 상태 UI를 제공한다.
- **`Q9` · 릴리스 이력 및 1차 데이터 어댑터**: 릴리스 이력 모달(`dashboard-release-history`)은 정적 모듈(`src/data/releases.ts`)로 관리하며 헤더 버전 배지와 동기화한다. 프론트엔드 1차 구현은 27개 모델 TypeScript 계약과 Mock 데이터 어댑터로 최소 기능 슬라이스 단위로 완성한 뒤, 실제 Supabase Read-Only BFF 쿼리 어댑터로 교체한다.

정의가 확정되면 PRD와 해당 프레임의 매핑을 함께 수정한다. 정의는 유지하고 표시 방식만 바꿀 때는 `models[].key`를 바꾸지 않는다.
