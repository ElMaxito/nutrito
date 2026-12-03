import { DatabaseSync } from 'node:sqlite';

/** The slice of D1 the Worker uses, on top of an in-memory SQLite database. */
export function createD1(): D1Database {
  const db = new DatabaseSync(':memory:');

  const statement = (sql: string, params: unknown[] = []) => {
    const run = () => {
      const stmt = db.prepare(sql);
      return stmt.columns().length
        ? { results: stmt.all(...(params as never[])), meta: { changes: 0 } }
        : { results: [], meta: { changes: Number(stmt.run(...(params as never[])).changes) } };
    };
    return {
      bind: (...values: unknown[]) => statement(sql, values),
      first: async (col?: string) => {
        const row = run().results[0] as Record<string, unknown> | undefined;
        return row ? (col ? row[col] : row) : null;
      },
      all: async () => ({ success: true, ...run() }),
      run: async () => ({ success: true, ...run() }),
      exec: run,
    };
  };

  return {
    prepare: (sql: string) => statement(sql),
    // Like D1, a batch is one transaction.
    batch: async (stmts: ReturnType<typeof statement>[]) => {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => ({ success: true, ...s.exec() }));
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  } as unknown as D1Database;
}
