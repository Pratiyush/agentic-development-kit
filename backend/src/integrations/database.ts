import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: config.database.url,
      min: config.database.poolMin,
      max: config.database.poolMax,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      console.error('[DB] Unexpected pool error:', err.message);
    });
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const db = getPool();
  try {
    return await db.query<T>(sql, params);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[DB] Query error:', message, '\nSQL:', sql);
    throw err;
  }
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const db = getPool();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getDatabaseSchema(): Promise<string> {
  try {
    type SchemaRow = { table_name: string; column_name: string; data_type: string; is_nullable: string };
    const result = await query<SchemaRow>(
      `SELECT
        t.table_name,
        c.column_name,
        c.data_type,
        c.is_nullable
      FROM information_schema.tables t
      JOIN information_schema.columns c ON c.table_name = t.table_name
        AND c.table_schema = t.table_schema
      WHERE t.table_schema = 'public'
        AND t.table_type = 'BASE TABLE'
      ORDER BY t.table_name, c.ordinal_position`
    );

    if (result.rows.length === 0) {
      return 'No tables found in the database.';
    }

    const tables: Record<string, string[]> = {};
    for (const row of result.rows) {
      if (!tables[row.table_name]) {
        tables[row.table_name] = [];
      }
      const nullable = row.is_nullable === 'YES' ? 'NULL' : 'NOT NULL';
      tables[row.table_name].push(`  ${row.column_name} ${row.data_type} ${nullable}`);
    }

    const schemaLines = Object.entries(tables).map(([tableName, columns]) => {
      return `TABLE ${tableName}:\n${columns.join('\n')}`;
    });

    return schemaLines.join('\n\n');
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[DB] Error fetching schema:', message);
    return `Error fetching schema: ${message}`;
  }
}

export async function testConnection(): Promise<boolean> {
  try {
    await query('SELECT 1 as ok');
    return true;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
