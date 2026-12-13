# 0003 UI 전용 상태의 클라이언트 전환, zod 번들 분리 및 PPR 정적 셸 확장

- 상태: 승인됨
- 날짜: 2026-12-14

## 배경

초기 구현에서는 전역 필터 3종(`period`, `revisitDays`, `excludeTest`)뿐 아니라 UI 표현 상태 4종(`tab`, `selectedKpi`, `bucket`, `funnelBasis`) 변경에도 `router.replace()`를 호출했다. 이로 인해 다음 세 가지 비효율이 발생했다.

1. KPI 카드 선택·일별/주별 전환·탭 이동마다 RSC 서버 왕복이 발생해 전체 `DashboardPayload`가 재직렬화되고 `isPending`으로 본문이 흐려졌다.
2. `page.tsx`가 헤더까지 전부 `<Suspense>` 내부에 감싸고 있어 PPR 정적 셸이 회색 스켈레톤에 머물렀다.
3. 클라이언트 컴포넌트가 `src/lib/filters.ts`를 import하면서 서버용 `zod`가 클라이언트 최대 청크에 함께 번들되었다.

## 결정

1. **전역 필터 vs UI 전용 상태의 전환 경로 분리**:
   - **전역 BFF 캐시 키 필터 3종(`period`, `revisitDays`, `excludeTest`)** 만 `router.replace()`로 서버 데이터를 다시 요청한다.
   - **UI 전용 상태 4종(`tab`, `selectedKpi`, `bucket`, `funnelBasis`)** 은 `DashboardViewContext`(`useDashboardView()`)에서 로컬 상태를 즉시 갱신하고 Next.js가 공식 통합하는 `window.history.replaceState()`로 URL을 동기화한다. `NAV-04`(URL 공유·새로고침 복원)를 유지하면서도 RSC 서버 왕복과 `isPending` 흐림을 제거한다.
2. **PPR 정적 셸 확장 및 모달 상태 국소화**:
   - `searchParams`나 DB 응답에 의존하지 않는 `AppHeader`(브랜드·로고·`ReleaseBadgeTrigger`)를 `<Suspense>` 바깥 정적 셸로 분리하고, 동적 `FreshnessBadgeSlot`만 작은 `<Suspense>`로 스트리밍한다.
   - `ReleaseHistoryModal`과 `CoreHypothesisModal`의 열림 상태를 각각 `ReleaseBadgeTrigger`·`CoreHypothesisBanner` 하위 컴포넌트로 국소화해 모달 개폐 시 본문·차트 재렌더를 차단한다.
3. **클라이언트 번들 경량화 및 탭 분할**:
   - 허용 목록 상수·경량 `includes` 파서·URL 직렬화를 `zod` 없는 `src/lib/filter-params.ts`로 분리해 클라이언트 번들에서 `zod`를 제거한다. (`zod`는 서버 환경변수·향후 API 응답 계약 검증 전용으로 유지)
   - `RetentionTab`과 `HypothesesTab`을 `next/dynamic`으로 분할해 초기 개요 진입 시 비활성 탭의 차트 청크 부담을 줄인다(SSR 유지).

## 대안

- **모든 상태를 `router.replace()`로 유지**: URL 동기화 구현은 단순하지만, 이미 브라우저에 내려온 데이터 안에서 KPI 카드 하나를 바꿀 때마다 서버 왕복이 발생해 UX와 서버리스 콜드 스타트 응답성이 크게 떨어지므로 기각했다.
- **`reactCompiler: true` 즉시 도입**: 추가 Babel 플러그인과 빌드 파이프라인 복잡도가 생기며, 모달 국소화·클라이언트 컨텍스트·차트 데이터 `useMemo`만으로 주요 불필요 재렌더가 충분히 해소되므로 1차에서는 보류했다.

## 영향과 한계

- 초기 SSR 요청(`/?tab=hypotheses&funnelBasis=user` 등)에서는 서버가 여전히 `initialView`를 전달해 첫 HTML부터 정확한 탭·단위를 렌더한다.
- 브라우저 뒤로/앞으로 이동 시 `useSearchParams()` 변화를 감지해 `DashboardViewContext`가 URL과 자동 동기화된다.
