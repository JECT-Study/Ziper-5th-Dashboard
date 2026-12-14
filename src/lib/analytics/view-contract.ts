/**
 * ziper_analytics 비식별 SQL View 계약 명세 (db/bootstrap-analytics-ro.sql 1:1 대응).
 *
 * - PostgreSQL information_schema.columns 의 (table_name, ordinal_position, column_name, udt_name)을
 *   이 계약과 정확히 대조한다.
 * - 서버 마이그레이션이나 뷰 정의 변경으로 컬럼 이름·순서·타입이 조금이라도 바뀌거나
 *   금지된 PII 컬럼이 유입되면 테스트 및 /api/health 가 즉시 실패한다.
 */

export interface ViewColumnContract {
  readonly name: string;
  /** PostgreSQL information_schema.columns.udt_name (예: int8, varchar, text, bool, timestamptz) */
  readonly udtName: 'int8' | 'varchar' | 'text' | 'bool' | 'timestamptz';
}

export interface ViewContract {
  readonly viewName: string;
  readonly columns: readonly ViewColumnContract[];
}

export const ANALYTICS_SCHEMA_NAME = 'ziper_analytics' as const;

export const EXPECTED_VIEW_CONTRACTS: readonly ViewContract[] = [
  {
    viewName: 'v_users',
    columns: [
      { name: 'user_id', udtName: 'int8' },
      { name: 'status', udtName: 'varchar' },
      { name: 'auth_provider', udtName: 'varchar' },
      { name: 'created_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_product_cards',
    columns: [
      { name: 'card_id', udtName: 'int8' },
      { name: 'user_id', udtName: 'int8' },
      { name: 'shop', udtName: 'varchar' },
      { name: 'normalized_host', udtName: 'text' },
      { name: 'mall_key', udtName: 'text' },
      { name: 'is_supported_mall', udtName: 'bool' },
      { name: 'metadata_source', udtName: 'varchar' },
      { name: 'status', udtName: 'varchar' },
      { name: 'has_memo', udtName: 'bool' },
      { name: 'is_deleted', udtName: 'bool' },
      { name: 'deleted_at', udtName: 'timestamptz' },
      { name: 'created_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_user_card_events',
    columns: [
      { name: 'event_id', udtName: 'int8' },
      { name: 'user_id', udtName: 'int8' },
      { name: 'card_id', udtName: 'int8' },
      { name: 'event_type', udtName: 'varchar' },
      { name: 'viewed_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_product_boards',
    columns: [
      { name: 'board_id', udtName: 'int8' },
      { name: 'user_id', udtName: 'int8' },
      { name: 'modifiable', udtName: 'bool' },
      { name: 'is_deleted', udtName: 'bool' },
      { name: 'deleted_at', udtName: 'timestamptz' },
      { name: 'created_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_product_board_cards',
    columns: [
      { name: 'link_id', udtName: 'int8' },
      { name: 'board_id', udtName: 'int8' },
      { name: 'card_id', udtName: 'int8' },
      { name: 'created_at', udtName: 'timestamptz' },
      { name: 'is_deleted', udtName: 'bool' },
      { name: 'deleted_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_tags',
    columns: [
      { name: 'tag_id', udtName: 'int8' },
      { name: 'user_id', udtName: 'int8' },
      { name: 'is_default', udtName: 'bool' },
      { name: 'created_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_product_card_tags',
    columns: [
      { name: 'card_id', udtName: 'int8' },
      { name: 'tag_id', udtName: 'int8' },
      { name: 'created_at', udtName: 'timestamptz' },
    ],
  },
  {
    viewName: 'v_user_actions',
    columns: [
      { name: 'user_id', udtName: 'int8' },
      { name: 'action_category', udtName: 'text' },
      { name: 'action_type', udtName: 'text' },
      { name: 'action_at', udtName: 'timestamptz' },
    ],
  },
] as const;

/** ziper_analytics 뷰 어느 곳에도 절대 노출되면 안 되는 PII/원문 컬럼 목록 */
export const FORBIDDEN_VIEW_PII_COLUMNS = [
  'email',
  'password_hash',
  'nickname',
  'provider_id',
  'token_hash',
  'previous_token_hash',
  'code_hash',
  'user_agent',
  'product_title',
  'memo',
  'image_url',
  'product_url',
  'shared_url',
  'name',
  'title',
] as const;

/** ziper_dashboard_ro 가 절대 직접 SELECT 할 수 없어야 하는 원본 스키마 테이블 목록 */
export const FORBIDDEN_RAW_TABLES = [
  'ziper.users',
  'ziper.oauth_users',
  'ziper.sessions',
  'ziper.auth_codes',
  'ziper.email_verification_failures',
  'ziper.oauth_signup_tickets',
  'ziper.product_cards',
  'ziper.product_boards',
  'ziper.product_board_card',
  'ziper.tags',
  'ziper.product_card_tags',
  'ziper.user_card_events',
] as const;

export interface ActualViewColumnRow {
  table_name: string;
  column_name: string;
  ordinal_position: number;
  udt_name: string;
}

export const MAX_STATEMENT_TIMEOUT_MS = 5_000 as const;

const PG_DURATION_UNIT_MS: Record<string, number> = {
  us: 0.001,
  ms: 1,
  s: 1_000,
  min: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/**
 * PostgreSQL SHOW statement_timeout 문자열(예: "5s", "5000ms", "0", "1min")을 ms로 파싱한다.
 */
export function parsePgStatementTimeoutMs(raw: string | null): number | null {
  if (raw === null) return null;
  const trimmed = raw.trim();
  const match = /^(\d+)(us|ms|s|min|h|d)?$/.exec(trimmed);
  if (!match) return null;
  const amount = Number.parseInt(match[1], 10);
  if (!Number.isFinite(amount)) return null;
  const unit = match[2] ?? 'ms';
  return amount * PG_DURATION_UNIT_MS[unit];
}

/** DB 계약(docs/database.md): statement_timeout 은 0(무제한)이 아니며 5초(5000ms) 이하여야 한다. */
export function isStatementTimeoutWithinContract(raw: string | null): boolean {
  const ms = parsePgStatementTimeoutMs(raw);
  return ms !== null && ms > 0 && ms <= MAX_STATEMENT_TIMEOUT_MS;
}

export interface ViewContractDiff {
  valid: boolean;
  verifiedViewCount: number;
  verifiedViews: string[];
  missingViews: string[];
  unexpectedViews: string[];
  columnMismatches: string[];
  piiViolations: string[];
}

export function diffViewContract(actualRows: readonly ActualViewColumnRow[]): ViewContractDiff {
  const actualByView = new Map<string, ActualViewColumnRow[]>();
  for (const row of actualRows) {
    const list = actualByView.get(row.table_name) ?? [];
    list.push(row);
    actualByView.set(row.table_name, list);
  }
  for (const list of actualByView.values()) {
    list.sort((a, b) => a.ordinal_position - b.ordinal_position);
  }

  const expectedNames = new Set(EXPECTED_VIEW_CONTRACTS.map((v) => v.viewName));
  const missingViews: string[] = [];
  const unexpectedViews: string[] = [];
  const columnMismatches: string[] = [];
  const piiViolations: string[] = [];

  for (const viewName of actualByView.keys()) {
    if (!expectedNames.has(viewName)) {
      unexpectedViews.push(viewName);
    }
  }
  unexpectedViews.sort();

  const forbiddenSet = new Set<string>(FORBIDDEN_VIEW_PII_COLUMNS);
  for (const [viewName, cols] of actualByView.entries()) {
    for (const col of cols) {
      if (forbiddenSet.has(col.column_name.toLowerCase())) {
        piiViolations.push(`${viewName}.${col.column_name}`);
      }
    }
  }
  piiViolations.sort();

  const verifiedViews: string[] = [];

  for (const expected of EXPECTED_VIEW_CONTRACTS) {
    const actual = actualByView.get(expected.viewName);
    if (!actual || actual.length === 0) {
      missingViews.push(expected.viewName);
      continue;
    }

    const beforeCount = columnMismatches.length;
    const actualByName = new Map(actual.map((col) => [col.column_name, col]));
    const expectedByName = new Map(
      expected.columns.map((col, index) => [col.name, { ...col, position: index + 1 }]),
    );

    for (const [colName, exp] of expectedByName.entries()) {
      const act = actualByName.get(colName);
      if (!act) {
        columnMismatches.push(`${expected.viewName}: missing column "${colName}" (${exp.udtName})`);
        continue;
      }
      if (act.udt_name !== exp.udtName) {
        columnMismatches.push(
          `${expected.viewName}.${colName}: expected udt_name="${exp.udtName}", got "${act.udt_name}"`,
        );
      }
      if (act.ordinal_position !== exp.position) {
        columnMismatches.push(
          `${expected.viewName}.${colName}: expected ordinal_position=${exp.position}, got ${act.ordinal_position}`,
        );
      }
    }

    for (const act of actual) {
      if (!expectedByName.has(act.column_name)) {
        columnMismatches.push(
          `${expected.viewName}: unexpected extra column "${act.column_name}" (${act.udt_name})`,
        );
      }
    }

    if (columnMismatches.length === beforeCount) {
      verifiedViews.push(expected.viewName);
    }
  }

  const valid =
    missingViews.length === 0 &&
    unexpectedViews.length === 0 &&
    columnMismatches.length === 0 &&
    piiViolations.length === 0;

  return {
    valid,
    verifiedViewCount: verifiedViews.length,
    verifiedViews,
    missingViews,
    unexpectedViews,
    columnMismatches,
    piiViolations,
  };
}
