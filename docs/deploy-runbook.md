# Vercel Hobby 배포 및 Supabase 운영 연결 런북 (Step 3)

비밀 값(`DATABASE_URL`, DB 비밀번호, Vercel OAuth 세션)은 저장소나 에이전트 환경에 두지 않으므로, 아래 3단계는 권한 보유자(DBA / Vercel 계정 소유자)가 직접 실행한다.

---

## 1. 운영 Supabase Read-Only 역할 및 8개 비식별 뷰 프로비저닝

운영 Supabase DB에 DBA(또는 `ziper_migrator` 동등 권한) 연결 문자열 `ADMIN_DB_URL`로 [db/bootstrap-analytics-ro.sql](../db/bootstrap-analytics-ro.sql)을 적용한다. 비밀번호는 셸 히스토리에 남지 않도록 환경변수나 프롬프트로 전달한다.

```sh
# 1) ziper_dashboard_ro 전용 강력한 무작위 비밀번호 생성
RO_PASS=$(openssl rand -base64 24)

# 2) 운영 Supabase PostgreSQL에 역할 + ziper_analytics 8개 비식별 뷰 생성
psql "$ADMIN_DB_URL" -v ON_ERROR_STOP=1 -v dashboard_ro_password="$RO_PASS" -f db/bootstrap-analytics-ro.sql
```

> 주의: `ziper_app`이나 `ziper_migrator` 계정을 대시보드에 재사용하지 않는다.

---

## 2. Vercel Hobby 프로젝트 연결 (`JECT-Study/Ziper-5th-Dashboard` · Public)

`JECT-Study/Ziper-5th-Dashboard`는 Public Organization 저장소이므로 Vercel Hobby 무료 플랜에서 네이티브 Git 연동과 PR Preview를 지원한다([vercel.json](../vercel.json)의 서울 단일 리전 `icn1` 자동 적용).

### 웹 콘솔(권장, 1분)
1. [Vercel Dashboard](https://vercel.com/new) → **Import Git Repository** → `JECT-Study/Ziper-5th-Dashboard` 선택
2. **Environment Variables** 설정 (Production & Preview):
   - `DASHBOARD_DATA_SOURCE` = `supabase` *(운영 DB 준비 전 화면 확인만 먼저 하려면 `mock`으로 시작 가능)*
   - `DATABASE_URL` = `postgresql://ziper_dashboard_ro.<project-ref>:<RO_PASS>@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres?sslmode=verify-full`
   - `DATABASE_SSL_ROOT_CERT_BASE64` = *(Supabase CA PEM 필요 시 `base64 -i prod-ca-2021.crt | tr -d '\n'` 결과)*
   - `EXCLUDED_USER_IDS` = *(내부·QA 계정 ID 쉼표 구분, 예: `1,2,3`)*
3. **Deploy** 클릭 → 기본 `*.vercel.app` 무료 상시 URL 발급

### CLI로 배포할 경우
```sh
vercel login
vercel link
vercel env add DASHBOARD_DATA_SOURCE production
vercel env add DATABASE_URL production
vercel env add EXCLUDED_USER_IDS production
vercel --prod
```

---

## 3. 라이브 배포 검증 및 추후 `dashboard.ziper.cc` 커스텀 도메인 연결

배포 완료 직후 로컬(또는 GitHub Actions `preview-api-contract.yml` 수동 실행)에서 실제 운영 URL을 검증한다.

```sh
npm run verify:api -- \
  --base-url="https://<발급된-프로젝트>.vercel.app" \
  --expect-source=supabase
```

- `GET /api/health`가 `HTTP 200`, `views: 8/8`, `readOnlyEnforced: true`, `statementTimeout: "5s"`를 반환하면 운영 DB 연결과 SQL View 계약이 정상이다.
- Vercel Preview에 Deployment Protection이 켜져 있다면 GitHub 저장소 Secrets에 `VERCEL_AUTOMATION_BYPASS_SECRET`을 등록해 PR Preview 자동 검증 워크플로([preview-api-contract.yml](../.github/workflows/preview-api-contract.yml))가 동작하도록 한다.
- 추후 `ziper.cc` DNS 권한 확보 시 Vercel 프로젝트 **Settings → Domains**에 `dashboard.ziper.cc`를 추가하고 안내되는 CNAME 레코드만 등록하면 코드 변경 없이 전환된다.
