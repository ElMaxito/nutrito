import {
  authenticate, authMode, checkEmail, checkPassword, clearSessionCookie, hashPassword, maybeRefreshSessionCookie,
  randomToken, sessionCookie, sha256Hex, verifyPassword,
} from './auth';
import { HttpError, type Env, type User } from './env';
import { ensureSchema } from './schema';
import * as v from './validate';

interface Ctx {
  req: Request;
  env: Env;
  params: string[];
  url: URL;
  /** Response headers, e.g. for `Set-Cookie`. */
  headers: Headers;
}
type Handler = (ctx: Ctx & { user: User }) => Promise<unknown>;
type PublicHandler = (ctx: Ctx) => Promise<unknown>;

const routes: Array<{ method: string; pattern: RegExp; handler: Handler; public: boolean }> = [];
const add = (method: string, path: string, handler: Handler, pub: boolean) =>
  routes.push({ method, pattern: new RegExp(`^/api${path.replace(/:\w+/g, '([^/]+)')}/?$`), handler, public: pub });
const route = (method: string, path: string, handler: Handler) => add(method, path, handler, false);
/** Reachable without being signed in (sign-in itself). */
const publicRoute = (method: string, path: string, handler: PublicHandler) => add(method, path, handler as Handler, true);

const body = async (req: Request) => {
  const mediaType = (req.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new HttpError(415, 'Content-Type must be application/json');
  }
  try {
    return (await req.json()) as any;
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
};
/** `decodeURIComponent` that answers 400 instead of crashing on malformed escapes. */
const decodeParam = (raw: string) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, 'Malformed URL parameter');
  }
};
const parse = <T>(row: { data: string }) => JSON.parse(row.data) as T;

/** Run statements in D1 batches (atomic per batch). */
async function batch(db: D1Database, stmts: D1PreparedStatement[], size = 100) {
  for (let i = 0; i < stmts.length; i += size) await db.batch(stmts.slice(i, i + size));
}

// ---------------------------------------------------------------- account

route('GET', '/me', async ({ req, env, user, headers }) => {
  const refreshed = await maybeRefreshSessionCookie(req, env, user);
  if (refreshed) headers.append('Set-Cookie', refreshed);
  return { id: user.id, email: user.email, authMode: user.mode, role: user.role };
});

// ---------------------------------------------------------------- built-in sign-in
// Only active when neither Cloudflare Access nor AUTH_DISABLED is configured.

const WEEK = 7 * 86_400_000;

const requireBuiltin = (env: Env) => {
  if (authMode(env) !== 'builtin') throw new HttpError(400, 'Built-in sign-in is not enabled on this deployment', 'not_builtin');
};

/** Account management needs a browser session, not an API token, and (for invites) the owner. */
const requireSession = (env: Env, user: User, owner = false) => {
  requireBuiltin(env);
  if (user.viaToken) throw new HttpError(403, 'Not available with an API token');
  if (owner && user.role !== 'owner') throw new HttpError(403, 'Only the owner can do this');
};

const signedIn = async ({ req, env, headers }: Ctx, id: string, email: string, role: 'owner' | 'member', passwordHash: string) => {
  headers.append('Set-Cookie', await sessionCookie(req, env, id, passwordHash));
  return { id, email, authMode: 'builtin', role };
};

const credentials = async (req: Request) => {
  const b = await body(req);
  return { b, email: checkEmail(b?.email), password: checkPassword(b?.password) };
};

publicRoute('GET', '/auth/status', async ({ env, url }) => {
  const mode = authMode(env);
  const invite = url.searchParams.get('invite');
  const hasUsers = !!(await env.DB.prepare(`SELECT 1 AS x FROM users LIMIT 1`).first());
  if (!invite || mode !== 'builtin') return { mode, hasUsers };
  const valid = await env.DB.prepare(`SELECT 1 AS x FROM invites WHERE code = ? AND used_by IS NULL AND expires_at > ?`)
    .bind(invite, Date.now())
    .first();
  return { mode, hasUsers, inviteValid: !!valid };
});

/** First run: the first account becomes the owner; after that, sign-ups are closed (invites only). */
publicRoute('POST', '/auth/setup', async (ctx) => {
  requireBuiltin(ctx.env);
  const { email, password } = await credentials(ctx.req);
  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const res = await ctx.env.DB.prepare(
    `INSERT INTO users (id, email, password_hash, role, created_at)
     SELECT ?1, ?2, ?3, 'owner', ?4 WHERE NOT EXISTS (SELECT 1 FROM users)`,
  )
    .bind(id, email, passwordHash, Date.now())
    .run();
  if (res.meta.changes !== 1) throw new HttpError(403, 'Instance is already set up. Please sign in.', 'already_setup');
  return signedIn(ctx, id, email, 'owner', passwordHash);
});

publicRoute('POST', '/auth/login', async (ctx) => {
  requireBuiltin(ctx.env);
  const { email, password } = await credentials(ctx.req).catch(() => {
    throw new HttpError(401, 'Invalid email or password');
  });
  const row = await ctx.env.DB.prepare(`SELECT id, email, password_hash, role FROM users WHERE email = ?`)
    .bind(email)
    .first<{ id: string; email: string; password_hash: string; role: 'owner' | 'member' }>();
  // Unknown emails cost the same time as wrong passwords, and get the same answer.
  const ok = row ? await verifyPassword(password, row.password_hash) : (await hashPassword(password), false);
  if (!row || !ok) throw new HttpError(401, 'Invalid email or password');
  return signedIn(ctx, row.id, row.email, row.role, row.password_hash);
});

publicRoute('POST', '/auth/logout', async ({ req, headers }) => {
  headers.append('Set-Cookie', clearSessionCookie(req));
  return { ok: true };
});

/** Join through a single-use invite link. */
publicRoute('POST', '/auth/register', async (ctx) => {
  requireBuiltin(ctx.env);
  const { b, email, password } = await credentials(ctx.req);
  const code = v.str(b.inviteCode, 200);
  const id = crypto.randomUUID();
  const now = Date.now();
  const passwordHash = await hashPassword(password);

  const claim = await ctx.env.DB.prepare(
    `UPDATE invites SET used_by = ?1, used_at = ?2 WHERE code = ?3 AND used_by IS NULL AND expires_at > ?2`,
  )
    .bind(id, now, code)
    .run();
  if (claim.meta.changes !== 1) throw new HttpError(403, 'This invite link is invalid or has expired', 'invalid_invite');

  try {
    await ctx.env.DB.prepare(`INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, 'member', ?)`)
      .bind(id, email, passwordHash, now)
      .run();
  } catch (e) {
    // Don't burn the invite on a mistake (e.g. the email is taken).
    await ctx.env.DB.prepare(`UPDATE invites SET used_by = NULL, used_at = NULL WHERE code = ?`).bind(code).run();
    if (/UNIQUE/i.test(String(e))) throw new HttpError(409, 'An account with this email already exists');
    throw e;
  }
  return signedIn(ctx, id, email, 'member', passwordHash);
});

route('GET', '/auth/invites', async ({ env, user }) => {
  requireSession(env, user, true);
  const { results } = await env.DB.prepare(
    `SELECT code, expires_at AS expiresAt, created_by AS createdBy FROM invites
     WHERE used_by IS NULL AND expires_at > ? ORDER BY expires_at DESC`,
  )
    .bind(Date.now())
    .all();
  return results;
});

route('POST', '/auth/invites', async ({ env, user }) => {
  requireSession(env, user, true);
  const code = randomToken(24);
  const expiresAt = Date.now() + WEEK;
  await env.DB.prepare(`INSERT INTO invites (code, created_by, expires_at) VALUES (?, ?, ?)`).bind(code, user.id, expiresAt).run();
  return { code, expiresAt };
});

route('DELETE', '/auth/invites/:code', async ({ env, user, params }) => {
  requireSession(env, user, true);
  await env.DB.prepare(`DELETE FROM invites WHERE code = ? AND used_by IS NULL`).bind(decodeParam(params[0])).run();
  return { ok: true };
});

route('POST', '/auth/password', async ({ req, env, user, headers }) => {
  requireSession(env, user);
  const b = await body(req);
  const next = checkPassword(b?.newPassword);
  const row = await env.DB.prepare(`SELECT password_hash FROM users WHERE id = ?`).bind(user.id).first<{ password_hash: string }>();
  if (!row || typeof b?.currentPassword !== 'string' || !(await verifyPassword(b.currentPassword, row.password_hash))) {
    throw new HttpError(403, 'Current password is incorrect');
  }
  const nextHash = await hashPassword(next);
  await env.DB.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).bind(nextHash, user.id).run();
  // Rotate this session cookie; all older sessions signed for the previous hash are now invalid.
  headers.append('Set-Cookie', await sessionCookie(req, env, user.id, nextHash));
  return { ok: true };
});

route('GET', '/auth/tokens', async ({ env, user }) => {
  requireSession(env, user);
  const { results } = await env.DB.prepare(
    `SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC`,
  )
    .bind(user.id)
    .all();
  return results;
});

/** The token itself is shown once; only its hash is stored. */
route('POST', '/auth/tokens', async ({ req, env, user }) => {
  requireSession(env, user);
  const name = v.str((await body(req))?.name, 60).trim();
  if (!name) throw new HttpError(400, 'Give the token a name');
  const id = crypto.randomUUID();
  const token = `ntr_${randomToken(32)}`;
  const createdAt = Date.now();
  await env.DB.prepare(`INSERT INTO api_tokens (id, user_id, name, token_hash, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(id, user.id, name, await sha256Hex(token), createdAt)
    .run();
  return { id, name, token, createdAt };
});

route('DELETE', '/auth/tokens/:id', async ({ env, user, params }) => {
  requireSession(env, user);
  await env.DB.prepare(`DELETE FROM api_tokens WHERE id = ? AND user_id = ?`).bind(decodeParam(params[0]), user.id).run();
  return { ok: true };
});

// ---------------------------------------------------------------- diary

const entryStmt = (env: Env, user: User, e: any) => {
  const item = v.logItem(e?.item);
  if (!v.isDay(e?.day)) throw new HttpError(400, 'Invalid day');
  return env.DB.prepare(
    `INSERT INTO entries (id, user_id, day, meal_type, position, food_id, data, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
     ON CONFLICT(id) DO UPDATE SET day = ?3, meal_type = ?4, position = ?5, food_id = ?6, data = ?7
     WHERE entries.user_id = ?2`,
  ).bind(
    v.id(e?.id, 'entry id'),
    user.id,
    e.day,
    v.mealType(e?.mealType),
    v.num(e?.position, Date.now()),
    item.foodId || null,
    JSON.stringify(item),
    v.num(e?.createdAt, Date.now()),
  );
};

route('GET', '/entries', async ({ env, user, url }) => {
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to') ?? from;
  if (!v.isDay(from) || !v.isDay(to)) throw new HttpError(400, 'from/to must be YYYY-MM-DD');
  const { results } = await env.DB.prepare(
    `SELECT id, day, meal_type, position, data, created_at FROM entries
     WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY day, position`,
  )
    .bind(user.id, from, to)
    .all<{ id: string; day: string; meal_type: string; position: number; data: string; created_at: number }>();
  return results.map((r) => ({
    id: r.id,
    day: r.day,
    mealType: r.meal_type,
    position: r.position,
    createdAt: r.created_at,
    item: { ...parse<object>(r), id: r.id },
  }));
});

/** Create or update entries (idempotent – ids are generated by the client). */
route('POST', '/entries', async ({ req, env, user }) => {
  const { entries } = await body(req);
  await batch(env.DB, v.arr<any>(entries, 500).map((e) => entryStmt(env, user, e)));
  return { ok: true };
});

route('DELETE', '/entries', async ({ env, user, url }) => {
  const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean).slice(0, 500);
  await batch(env.DB, ids.map((id) => env.DB.prepare(`DELETE FROM entries WHERE id = ? AND user_id = ?`).bind(id, user.id)));
  return { ok: true };
});

/** Recently used foods, derived from the diary. */
route('GET', '/recent', async ({ env, user }) => {
  const { results } = await env.DB.prepare(
    `SELECT food_id AS foodId, MAX(created_at) AS lastUsed, COUNT(*) AS uses,
            (SELECT json_extract(e2.data, '$.servingSize') FROM entries e2
              WHERE e2.user_id = e.user_id AND e2.food_id = e.food_id
              ORDER BY e2.created_at DESC LIMIT 1) AS lastAmount
     FROM entries e
     WHERE user_id = ? AND food_id IS NOT NULL AND created_at > ?
     GROUP BY food_id ORDER BY lastUsed DESC LIMIT 40`,
  )
    .bind(user.id, Date.now() - 180 * 86_400_000)
    .all();
  return results;
});

// ---------------------------------------------------------------- foods (shared catalog)

route('GET', '/foods', async ({ env }) => {
  const { results } = await env.DB.prepare(`SELECT data FROM foods ORDER BY name COLLATE NOCASE`).all<{ data: string }>();
  return results.map(parse);
});

route('PUT', '/foods/:id', async ({ req, env, user, params }) => {
  const food = v.food({ ...(await body(req)), barcode: decodeParam(params[0]) });
  food.lastUpdated = Date.now();
  const prev = await env.DB.prepare(`SELECT data FROM foods WHERE id = ?`).bind(food.barcode).first<{ data: string }>();
  const old = prev ? parse<ReturnType<typeof v.food>>(prev) : null;
  const stmts = [
    env.DB.prepare(
      `INSERT INTO foods (id, name, data, created_by, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(id) DO UPDATE SET name = ?2, data = ?3, updated_at = ?5`,
    ).bind(food.barcode, food.name, JSON.stringify(food), user.id, food.lastUpdated),
  ];
  if (!old || old.price.amount !== food.price.amount || old.totalWeight !== food.totalWeight) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO price_history (food_id, amount, currency, store, weight, user_id, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(food.barcode, food.price.amount, food.price.currency, food.price.store, food.totalWeight, user.id, Date.now()),
    );
  }
  await env.DB.batch(stmts);
  return food;
});

/** Removes the item from the shared catalog; diary entries keep their own snapshot of nutrition and price. */
route('DELETE', '/foods/:id', async ({ env, params }) => {
  const id = decodeParam(params[0]);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM foods WHERE id = ?`).bind(id),
    env.DB.prepare(`DELETE FROM price_history WHERE food_id = ?`).bind(id),
  ]);
  return { ok: true };
});

route('GET', '/foods/:id/prices', async ({ env, params }) => {
  const { results } = await env.DB.prepare(
    `SELECT amount, currency, store, weight, recorded_at AS date FROM price_history WHERE food_id = ? ORDER BY recorded_at DESC LIMIT 100`,
  )
    .bind(decodeParam(params[0]))
    .all();
  return results;
});

// ---------------------------------------------------------------- meals (presets)

route('GET', '/meals', async ({ env, user }) => {
  const { results } = await env.DB.prepare(
    `SELECT id, user_id, data, updated_at FROM meals
     WHERE user_id = ? OR json_extract(data, '$.shared') = 1
     ORDER BY updated_at DESC`,
  )
    .bind(user.id)
    .all<{ id: string; user_id: string; data: string; updated_at: number }>();
  return results.map((r) => ({ ...parse<object>(r), id: r.id, lastUpdated: r.updated_at, isOwner: r.user_id === user.id }));
});

route('PUT', '/meals/:id', async ({ req, env, user, params }) => {
  const meal = v.meal(await body(req));
  const id = v.id(decodeParam(params[0]), 'meal id');
  await env.DB.prepare(
    `INSERT INTO meals (id, user_id, name, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(id) DO UPDATE SET name = ?3, data = ?4, updated_at = ?5 WHERE meals.user_id = ?2`,
  )
    .bind(id, user.id, meal.name, JSON.stringify(meal), Date.now())
    .run();
  return { ok: true };
});

route('DELETE', '/meals/:id', async ({ env, user, params }) => {
  await env.DB.prepare(`DELETE FROM meals WHERE id = ? AND user_id = ?`).bind(decodeParam(params[0]), user.id).run();
  return { ok: true };
});

// ---------------------------------------------------------------- goals & weight

route('GET', '/goal', async ({ env, user }) => {
  const row = await env.DB.prepare(`SELECT data, updated_at FROM goals WHERE user_id = ?`).bind(user.id).first<{ data: string; updated_at: number }>();
  return row ? { ...parse<object>(row), updatedAt: row.updated_at } : null;
});

route('PUT', '/goal', async ({ req, env, user }) => {
  const goal = v.goal(await body(req));
  await env.DB.prepare(`INSERT OR REPLACE INTO goals (user_id, data, updated_at) VALUES (?, ?, ?)`)
    .bind(user.id, JSON.stringify(goal), Date.now())
    .run();
  return goal;
});

route('GET', '/weights', async ({ env, user, url }) => {
  const limit = Math.min(1000, Math.max(1, v.num(url.searchParams.get('limit'), 90)));
  const { results } = await env.DB.prepare(
    `SELECT id, weight, measured_at AS date FROM weights WHERE user_id = ? ORDER BY measured_at DESC LIMIT ?`,
  )
    .bind(user.id, limit)
    .all();
  return results;
});

route('PUT', '/weights/:id', async ({ req, env, user, params }) => {
  const b = await body(req);
  const weight = v.num(b.weight);
  if (weight <= 0 || weight > 700) throw new HttpError(400, 'Invalid weight');
  await env.DB.prepare(
    `INSERT INTO weights (id, user_id, weight, measured_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(id) DO UPDATE SET weight = ?3, measured_at = ?4 WHERE weights.user_id = ?2`,
  )
    .bind(v.id(decodeParam(params[0])), user.id, weight, v.num(b.date, Date.now()))
    .run();
  return { ok: true };
});

route('DELETE', '/weights/:id', async ({ env, user, params }) => {
  await env.DB.prepare(`DELETE FROM weights WHERE id = ? AND user_id = ?`).bind(decodeParam(params[0]), user.id).run();
  return { ok: true };
});

// ---------------------------------------------------------------- import / export

/** Bulk JSON backup import. Safe to run repeatedly (idempotent). */
route('POST', '/import', async ({ req, env, user }) => {
  const b = await body(req);
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [];

  for (const raw of v.arr<any>(b.foods)) {
    const food = v.food(raw);
    // The catalog is shared: a far-future timestamp would make this row win every later import.
    food.lastUpdated = Math.min(food.lastUpdated, now);
    stmts.push(
      env.DB.prepare(
        `INSERT INTO foods (id, name, data, created_by, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET name = ?2, data = ?3, updated_at = ?5 WHERE excluded.updated_at > foods.updated_at`,
      ).bind(food.barcode, food.name, JSON.stringify(food), user.id, food.lastUpdated),
    );
  }
  for (const e of v.arr<any>(b.entries, 50_000)) stmts.push(entryStmt(env, user, e));
  for (const raw of v.arr<any>(b.meals)) {
    const meal = v.meal(raw);
    stmts.push(
      env.DB.prepare(
        `INSERT INTO meals (id, user_id, name, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET name = ?3, data = ?4, updated_at = ?5 WHERE meals.user_id = ?2`,
      ).bind(
        v.id(raw.id, 'meal id'), user.id, meal.name, JSON.stringify(meal), v.num(raw.lastUpdated, now),
      ),
    );
  }
  if (b.goal) {
    stmts.push(
      env.DB.prepare(`INSERT OR REPLACE INTO goals (user_id, data, updated_at) VALUES (?, ?, ?)`).bind(
        user.id, JSON.stringify(v.goal(b.goal)), now,
      ),
    );
  }
  for (const w of v.arr<any>(b.weights)) {
    if (v.num(w.weight) <= 0) continue;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO weights (id, user_id, weight, measured_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET weight = ?3, measured_at = ?4 WHERE weights.user_id = ?2`,
      ).bind(
        v.id(w.id), user.id, v.num(w.weight), v.num(w.date, now),
      ),
    );
  }
  await batch(env.DB, stmts);
  return { ok: true, written: stmts.length };
});

/** Everything that belongs to you, as one JSON file. */
route('GET', '/export', async ({ env, user }) => {
  const q = (sql: string) => env.DB.prepare(sql).bind(user.id).all<any>().then((r) => r.results);
  const [entries, meals, goal, weights, foods] = await Promise.all([
    q(`SELECT id, day, meal_type AS mealType, position, created_at AS createdAt, data FROM entries WHERE user_id = ? ORDER BY day, position`),
    q(`SELECT id, data, updated_at AS lastUpdated FROM meals WHERE user_id = ?`),
    q(`SELECT data FROM goals WHERE user_id = ?`),
    q(`SELECT id, weight, measured_at AS date FROM weights WHERE user_id = ?`),
    // The catalog is shared by all users of the deployment; included so a backup restores the items too.
    env.DB.prepare(`SELECT data FROM foods ORDER BY name COLLATE NOCASE`).all<{ data: string }>().then((r) => r.results),
  ]);
  return {
    format: 'nutrito-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    user: user.email,
    entries: entries.map(({ data, ...e }: any) => ({ ...e, item: { ...JSON.parse(data), id: e.id } })),
    meals: meals.map(({ data, ...m }: any) => ({ ...JSON.parse(data), ...m })),
    goal: goal[0] ? JSON.parse(goal[0].data) : null,
    weights,
    foods: foods.map(parse),
  };
});

// ---------------------------------------------------------------- dispatcher

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const MUTATING = new Set(['POST', 'PUT', 'DELETE']);

/**
 * CSRF: cookie-authenticated writes must come from our own origin. Browsers always
 * send `Origin` on cross-origin writes and `Sec-Fetch-Site` on modern engines; API
 * tokens (no cookies involved) are exempt.
 */
function checkSameOrigin(req: Request, url: URL) {
  const origin = req.headers.get('Origin');
  const site = req.headers.get('Sec-Fetch-Site');
  if ((origin && origin !== url.origin) || (site && site !== 'same-origin' && site !== 'none')) {
    throw new HttpError(403, 'Cross-origin request blocked');
  }
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const headers = new Headers(SECURITY_HEADERS);
  try {
    // Entry point for (re-)authentication: Cloudflare Access sends the user
    // through its login and back here; we then return to the app.
    if (url.pathname === '/api/login') {
      if (authMode(env) === 'access') await authenticate(req, env);
      return Response.redirect(new URL(authMode(env) === 'access' ? '/diary' : '/', url).toString(), 302);
    }
    const match = routes
      .map((r) => ({ r, m: url.pathname.match(r.pattern) }))
      .filter((x) => x.m);
    if (!match.length) throw new HttpError(404, 'Not found');
    const hit = match.find((x) => x.r.method === req.method);
    if (!hit) throw new HttpError(405, 'Method not allowed');
    if (!env.DB) throw new HttpError(500, 'No D1 database bound as "DB". Add a D1 binding named DB to the Worker.', 'no_db');

    // The schema comes first: built-in sign-in reads users, tokens and the session secret.
    await ensureSchema(env.DB);
    const user = hit.r.public ? undefined : await authenticate(req, env);
    if (MUTATING.has(req.method) && !user?.viaToken) checkSameOrigin(req, url);
    const result = await hit.r.handler({ req, env, user: user!, params: hit.m!.slice(1), url, headers });
    return Response.json(result, { headers });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, 'Internal error');
    if (!(e instanceof HttpError)) console.error(e);
    return Response.json({ error: err.message, code: err.code }, { status: err.status, headers: SECURITY_HEADERS });
  }
}
