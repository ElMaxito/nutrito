// The schema is created on demand, so a fresh D1 database works without a
// separate migration step ("connect the repo and deploy"). Statements are
// idempotent; add new ones at the end and bump SCHEMA_VERSION.

const SCHEMA_VERSION = 2;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // Shared product catalog. `data` holds the full item as JSON.
  `CREATE TABLE IF NOT EXISTS foods (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     data TEXT NOT NULL,
     created_by TEXT,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS price_history (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     food_id TEXT NOT NULL,
     amount REAL NOT NULL,
     currency TEXT NOT NULL,
     store TEXT,
     weight REAL,
     user_id TEXT,
     recorded_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS price_history_food ON price_history(food_id, recorded_at)`,
  // One row per diary entry. `data` holds the portion's absolute values.
  `CREATE TABLE IF NOT EXISTS entries (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     day TEXT NOT NULL,
     meal_type TEXT NOT NULL,
     position REAL NOT NULL,
     food_id TEXT,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS entries_user_day ON entries(user_id, day)`,
  `CREATE INDEX IF NOT EXISTS entries_user_food ON entries(user_id, food_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS meals (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     name TEXT NOT NULL,
     data TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS meals_user ON meals(user_id, updated_at)`,
  `CREATE TABLE IF NOT EXISTS goals (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS weights (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     weight REAL NOT NULL,
     measured_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS weights_user ON weights(user_id, measured_at)`,
  // v2: built-in sign-in (see auth.ts).
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     email TEXT UNIQUE NOT NULL,
     password_hash TEXT NOT NULL,
     role TEXT NOT NULL DEFAULT 'member',
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS invites (
     code TEXT PRIMARY KEY,
     created_by TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     used_by TEXT,
     used_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS api_tokens (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     name TEXT NOT NULL,
     token_hash TEXT UNIQUE NOT NULL,
     created_at INTEGER NOT NULL,
     last_used_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS api_tokens_user ON api_tokens(user_id)`,
];

const ready = new WeakMap<D1Database, Promise<void>>();

export function ensureSchema(db: D1Database): Promise<void> {
  let p = ready.get(db);
  if (!p) {
    p = (async () => {
      const row = await db
        .prepare(`SELECT value FROM meta WHERE key = 'schema_version'`)
        .first<{ value: string }>()
        .catch(() => null);
      if (row && Number(row.value) >= SCHEMA_VERSION) return;
      await db.batch([
        ...SCHEMA.map((sql) => db.prepare(sql)),
        db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)`).bind(String(SCHEMA_VERSION)),
      ]);
    })().catch((e) => {
      ready.delete(db); // retry on the next request
      throw e;
    });
    ready.set(db, p);
  }
  return p;
}
