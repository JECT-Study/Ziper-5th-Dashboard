import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import postgres, { type Sql } from 'postgres';

const ROOT_DIR = path.resolve(__dirname, '../..');
const BASE_SCHEMA_PATH = path.join(ROOT_DIR, 'db/test/ziper-base-schema.sql');
const BOOTSTRAP_SQL_PATH = path.join(ROOT_DIR, 'db/bootstrap-analytics-ro.sql');

export const TEST_RO_USER = 'ziper_dashboard_ro';
export const TEST_RO_PASSWORD = 'ziper_ci_ro_only_pass';

export interface PgTestContext {
  adminSql: Sql;
  roSql: Sql;
  roDatabaseUrl: string;
  reapplyBootstrapViews: () => Promise<void>;
  cleanup: () => Promise<void>;
}

function parseMigrationOrder(filename: string): [number, string] {
  const match = /^V(\d+)__/i.exec(filename);
  return [match ? Number.parseInt(match[1], 10) : 9999, filename];
}

function buildRoUrl(adminUrl: string): string {
  const parsed = new URL(adminUrl);
  parsed.username = TEST_RO_USER;
  parsed.password = TEST_RO_PASSWORD;
  return parsed.toString();
}

function renderBootstrapSql(dbName: string): string {
  const raw = readFileSync(BOOTSTRAP_SQL_PATH, 'utf-8');
  return raw
    .replaceAll(":'dashboard_ro_password'", `'${TEST_RO_PASSWORD}'`)
    .replace(
      /GRANT CONNECT ON DATABASE\s+\w+\s+TO ziper_dashboard_ro;/i,
      `GRANT CONNECT ON DATABASE "${dbName}" TO ziper_dashboard_ro;`,
    );
}

/**
 * PostgreSQL 17 테스트 DB를 깨끗이 초기화하고,
 * ziper 기본 스키마(또는 실제 서버 Flyway 마이그레이션) + db/bootstrap-analytics-ro.sql 을 적용한다.
 */
export async function setupPgContractDb(): Promise<PgTestContext> {
  const adminUrl = process.env.TEST_ADMIN_DATABASE_URL;
  if (!adminUrl) {
    throw new Error(
      'TEST_ADMIN_DATABASE_URL is required to run PG17 DB contract tests (e.g. postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable)',
    );
  }

  const parsedAdmin = new URL(adminUrl);
  const dbName = parsedAdmin.pathname.replace(/^\//, '') || 'postgres';
  const roDatabaseUrl = buildRoUrl(adminUrl);

  const adminSql = postgres(adminUrl, {
    ssl: parsedAdmin.searchParams.get('sslmode') === 'disable' ? false : 'prefer',
    max: 1,
    prepare: false,
    onnotice: () => {},
  });

  // 1. Reset schemas and test roles cleanly
  await adminSql.unsafe(`
    DROP SCHEMA IF EXISTS ziper_analytics CASCADE;
    DROP SCHEMA IF EXISTS ziper CASCADE;
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ziper_dashboard_ro') THEN
        REVOKE ALL PRIVILEGES ON DATABASE "${dbName}" FROM ziper_dashboard_ro;
        DROP ROLE ziper_dashboard_ro;
      END IF;
    END $$;
  `);

  // 2. Apply ziper base schema (real Flyway dir when provided, else standalone canonical fixture)
  const serverMigrationsDir = process.env.ZIPER_SERVER_MIGRATIONS_DIR?.trim();
  if (serverMigrationsDir) {
    await adminSql.unsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ziper_app') THEN
          CREATE ROLE ziper_app NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ziper_migrator') THEN
          CREATE ROLE ziper_migrator NOLOGIN;
        END IF;
      END $$;
      CREATE SCHEMA ziper;
      CREATE TABLE ziper.flyway_schema_history (installed_rank INT PRIMARY KEY);
    `);

    const files = readdirSync(serverMigrationsDir)
      .filter((f) => /^V\d+__.*\.sql$/i.test(f))
      .sort((a, b) => {
        const [na, fa] = parseMigrationOrder(a);
        const [nb, fb] = parseMigrationOrder(b);
        return na !== nb ? na - nb : fa.localeCompare(fb);
      });

    for (const file of files) {
      const ddl = readFileSync(path.join(serverMigrationsDir, file), 'utf-8');
      await adminSql.unsafe(ddl);
    }
  } else {
    const baseSchemaSql = readFileSync(BASE_SCHEMA_PATH, 'utf-8');
    await adminSql.unsafe(baseSchemaSql);
  }

  // 3. Execute exact db/bootstrap-analytics-ro.sql verbatim
  const bootstrapSql = renderBootstrapSql(dbName);
  await adminSql.unsafe(bootstrapSql);

  const roSql = postgres(roDatabaseUrl, {
    ssl: parsedAdmin.searchParams.get('sslmode') === 'disable' ? false : 'prefer',
    max: 1,
    prepare: false,
    fetch_types: false,
    connection: { TimeZone: 'Asia/Seoul' },
    onnotice: () => {},
  });

  const reapplyBootstrapViews = async () => {
    await adminSql.unsafe(`DROP SCHEMA IF EXISTS ziper_analytics CASCADE;`);
    // Re-create views & grant without recreating existing role
    const viewsOnlySql = bootstrapSql
      .replace(/CREATE ROLE ziper_dashboard_ro[\s\S]*?PASSWORD\s+'[^']+';/i, '')
      .replace(/ALTER ROLE ziper_dashboard_ro[^;]*;/gi, '')
      .replace(/GRANT CONNECT ON DATABASE[^;]*;/gi, '');
    await adminSql.unsafe(viewsOnlySql);
  };

  return {
    adminSql,
    roSql,
    roDatabaseUrl,
    reapplyBootstrapViews,
    cleanup: async () => {
      await roSql.end({ timeout: 2 });
      await adminSql.end({ timeout: 2 });
    },
  };
}
