import { authenticate, authMode } from './auth';
import { HttpError, type Env, type User } from './env';
import { ensureSchema } from './schema';
import * as v from './validate';

// Built-in Streamable HTTP MCP server at POST /mcp (JSON-RPC 2.0).
// Reuses the same Bearer API tokens (`ntr_...`) and D1 database as /api/*.

const PROTOCOL_VERSION = '2025-03-26';
const SERVER_INFO = { name: 'nutrito', version: '1.0.0' };
const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

interface JsonRpcReq {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, any>;
}

const okRpc = (id: string | number | null | undefined, result: unknown) =>
  Response.json({ jsonrpc: '2.0', id: id ?? null, result }, { headers: SECURITY_HEADERS });

const errRpc = (id: string | number | null | undefined, code: number, message: string, status = 200) =>
  Response.json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, { status, headers: SECURITY_HEADERS });

const todayUtc = () => new Date().toISOString().slice(0, 10);

const addDays = (day: string, delta: number) => {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const TOOLS = [
  {
    name: 'get_day_summary',
    description: 'Get logged meals, nutrition totals, food cost, daily goals, and remaining calories/protein for a given day (YYYY-MM-DD, defaults to today).',
    inputSchema: {
      type: 'object',
      properties: {
        day: { type: 'string', description: 'Local date YYYY-MM-DD (optional, defaults to today)' },
      },
    },
  },
  {
    name: 'search_foods',
    description: 'Search the household food catalog by name, brand, or barcode. Returns nutrition per 100g, serving size, package weight, and price.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search text (leave empty to list recent/all foods)' },
        limit: { type: 'number', description: 'Max results (1-50, default 20)' },
      },
    },
  },
  {
    name: 'list_meals',
    description: 'List saved meals (yours and shared household meals) with total calories, macros, fiber, cost, and % kcal from protein.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional filter text' },
      },
    },
  },
  {
    name: 'log_food',
    description: 'Log a food from the catalog into the diary. Calculates scaled calories, macros, fiber, and cost automatically on the server.',
    inputSchema: {
      type: 'object',
      required: ['food', 'grams'],
      properties: {
        food: { type: 'string', description: 'Barcode/ID or food name from search_foods' },
        grams: { type: 'number', description: 'Amount in grams (or ml)' },
        meal_type: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'], description: 'Meal slot (default: lunch)' },
        day: { type: 'string', description: 'Date YYYY-MM-DD (default: today)' },
      },
    },
  },
  {
    name: 'log_meal',
    description: 'Log an entire saved meal preset into the diary in one call.',
    inputSchema: {
      type: 'object',
      required: ['meal'],
      properties: {
        meal: { type: 'string', description: 'Meal ID or name from list_meals' },
        meal_type: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'], description: 'Meal slot (default: lunch)' },
        day: { type: 'string', description: 'Date YYYY-MM-DD (default: today)' },
      },
    },
  },
  {
    name: 'add_food',
    description: 'Create or update a food item in the shared household catalog (nutrition values are per 100g; price is for the whole package).',
    inputSchema: {
      type: 'object',
      required: ['name', 'calories'],
      properties: {
        name: { type: 'string' },
        brand: { type: 'string' },
        barcode: { type: 'string', description: 'Optional barcode or custom ID (auto-generated if omitted)' },
        calories: { type: 'number', description: 'kcal per 100g' },
        protein: { type: 'number', description: 'g per 100g' },
        carbs: { type: 'number', description: 'g per 100g' },
        fat: { type: 'number', description: 'g per 100g' },
        fiber: { type: 'number', description: 'g per 100g' },
        sugar: { type: 'number', description: 'g per 100g' },
        sodium: { type: 'number', description: 'mg per 100g' },
        serving_size: { type: 'number', description: 'Default serving in g (default 100)' },
        package_weight: { type: 'number', description: 'Package weight in g (for cost calculation)' },
        price: { type: 'number', description: 'Package price' },
        currency: { type: 'string', description: '3-letter currency code (default EUR)' },
        store: { type: 'string' },
      },
    },
  },
  {
    name: 'get_progress',
    description: 'Get daily averages (calories, protein, carbs, fat, fiber, cost), total spending, logged days, and latest weight over the last N days.',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Number of days (1-90, default 7)' },
      },
    },
  },
  {
    name: 'log_weight',
    description: 'Log a body weight measurement in kg.',
    inputSchema: {
      type: 'object',
      required: ['weight_kg'],
      properties: {
        weight_kg: { type: 'number', description: 'Body weight in kg' },
      },
    },
  },
] as const;

type StoredFood = ReturnType<typeof v.food>;

function scaleFood(food: StoredFood, grams: number) {
  const factor = grams / 100;
  const n = food.nutritionalInfo;
  const cost = food.totalWeight > 0 && food.price.amount > 0 ? (food.price.amount / food.totalWeight) * grams : 0;
  return {
    foodId: food.barcode,
    name: food.name,
    servingSize: grams,
    servingUnit: food.servingUnit || 'g',
    calories: round1(n.calories * factor),
    protein: round1(n.protein * factor),
    carbs: round1(n.carbs * factor),
    fat: round1(n.fat * factor),
    fiber: round1(n.fiber * factor),
    sugar: round1(n.sugar * factor),
    sodium: round1(n.sodium * factor),
    price: round2(cost),
    currency: food.price.currency || 'EUR',
  };
}

async function getDaySummary(env: Env, user: User, rawDay?: unknown) {
  const day = typeof rawDay === 'string' && v.isDay(rawDay) ? rawDay : todayUtc();
  const [entriesRes, goalRow] = await Promise.all([
    env.DB.prepare(
      `SELECT id, meal_type, data FROM entries WHERE user_id = ? AND day = ? ORDER BY position`,
    ).bind(user.id, day).all<{ id: string; meal_type: string; data: string }>(),
    env.DB.prepare(`SELECT data FROM goals WHERE user_id = ?`).bind(user.id).first<{ data: string }>(),
  ]);

  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, cost: 0 };
  let currency = 'EUR';
  const meals: Record<string, Array<{ id: string; name: string; grams: number; calories: number; protein: number; price: number }>> = {
    breakfast: [], lunch: [], dinner: [], snack: [],
  };

  for (const r of entriesRes.results) {
    const item = JSON.parse(r.data);
    totals.calories += v.num(item.calories);
    totals.protein += v.num(item.protein);
    totals.carbs += v.num(item.carbs);
    totals.fat += v.num(item.fat);
    totals.fiber += v.num(item.fiber);
    totals.sugar += v.num(item.sugar);
    totals.cost += v.num(item.price);
    if (item.currency) currency = item.currency;
    const slot = meals[r.meal_type] ?? meals.snack;
    slot.push({
      id: r.id,
      name: item.name,
      grams: round1(v.num(item.servingSize)),
      calories: Math.round(v.num(item.calories)),
      protein: round1(v.num(item.protein)),
      price: round2(v.num(item.price)),
    });
  }

  const goal = goalRow ? JSON.parse(goalRow.data) : { calories: 2000, macros: { protein: 120, carbs: 220, fat: 65, fiber: 30 } };
  const goalProtein = v.num(goal?.macros?.protein, 120);
  const goalCalories = v.num(goal?.calories, 2000);

  return {
    day,
    currency,
    totals: {
      calories: Math.round(totals.calories),
      protein: round1(totals.protein),
      carbs: round1(totals.carbs),
      fat: round1(totals.fat),
      fiber: round1(totals.fiber),
      sugar: round1(totals.sugar),
      cost: round2(totals.cost),
    },
    goal: {
      calories: Math.round(goalCalories),
      protein: Math.round(goalProtein),
      carbs: Math.round(v.num(goal?.macros?.carbs, 220)),
      fat: Math.round(v.num(goal?.macros?.fat, 65)),
      fiber: Math.round(v.num(goal?.macros?.fiber, 30)),
    },
    remaining: {
      calories: Math.round(goalCalories - totals.calories),
      protein: round1(goalProtein - totals.protein),
    },
    meals,
  };
}

async function callTool(name: string, args: Record<string, any>, env: Env, user: User) {
  switch (name) {
    case 'get_day_summary':
      return getDaySummary(env, user, args.day);

    case 'search_foods': {
      const q = fold(v.str(args.query, 100).trim());
      const limit = Math.min(50, Math.max(1, v.num(args.limit, 20)));
      const { results } = await env.DB.prepare(`SELECT data FROM foods ORDER BY name COLLATE NOCASE`).all<{ data: string }>();
      const foods = results.map((r) => JSON.parse(r.data) as StoredFood);
      const matched = q
        ? foods.filter((f) => fold(`${f.name} ${f.brand} ${f.barcode}`).includes(q))
        : foods;
      return {
        count: matched.length,
        foods: matched.slice(0, limit).map((f) => ({
          barcode: f.barcode,
          name: f.name,
          brand: f.brand,
          servingSize: f.servingSize,
          totalWeight: f.totalWeight,
          price: f.price.amount,
          currency: f.price.currency,
          per100g: {
            calories: round1(f.nutritionalInfo.calories),
            protein: round1(f.nutritionalInfo.protein),
            carbs: round1(f.nutritionalInfo.carbs),
            fat: round1(f.nutritionalInfo.fat),
            fiber: round1(f.nutritionalInfo.fiber),
          },
        })),
      };
    }

    case 'list_meals': {
      const q = fold(v.str(args.query, 100).trim());
      const { results } = await env.DB.prepare(
        `SELECT id, data FROM meals WHERE user_id = ? OR json_extract(data, '$.shared') = 1 ORDER BY updated_at DESC`,
      ).bind(user.id).all<{ id: string; data: string }>();
      const meals = results
        .map((r) => {
          const m = JSON.parse(r.data) as ReturnType<typeof v.meal>;
          let calories = 0, protein = 0, carbs = 0, fat = 0, fiber = 0, cost = 0;
          let currency = 'EUR';
          for (const { food, quantity } of m.foods) {
            const s = scaleFood(food, quantity);
            calories += s.calories;
            protein += s.protein;
            carbs += s.carbs;
            fat += s.fat;
            fiber += s.fiber;
            cost += s.price;
            currency = s.currency;
          }
          const macroKcal = protein * 4 + carbs * 4 + fat * 9;
          return {
            id: r.id,
            name: m.name,
            description: m.description,
            ingredients: m.foods.length,
            calories: Math.round(calories),
            protein: round1(protein),
            carbs: round1(carbs),
            fat: round1(fat),
            fiber: round1(fiber),
            proteinPct: macroKcal > 0 ? Math.round(((protein * 4) / macroKcal) * 100) : 0,
            cost: round2(cost),
            currency,
          };
        })
        .filter((m) => (!q ? true : fold(`${m.name} ${m.description}`).includes(q)));
      return { count: meals.length, meals };
    }

    case 'log_food': {
      const query = v.str(args.food, 200).trim();
      const grams = v.num(args.grams);
      if (!query || grams <= 0 || grams > 10_000) throw new HttpError(400, 'Provide a food name/barcode and grams > 0');
      const day = typeof args.day === 'string' && v.isDay(args.day) ? args.day : todayUtc();
      const mealType = args.meal_type ? v.mealType(args.meal_type) : 'lunch';

      const { results } = await env.DB.prepare(`SELECT data FROM foods`).all<{ data: string }>();
      const foods = results.map((r) => JSON.parse(r.data) as StoredFood);
      const qFold = fold(query);
      const food =
        foods.find((f) => f.barcode === query) ??
        foods.find((f) => fold(f.name) === qFold) ??
        foods.find((f) => fold(`${f.name} ${f.brand}`).includes(qFold));
      if (!food) throw new HttpError(404, `Food "${query}" not found in catalog. Call search_foods or add_food first.`);

      const now = Date.now();
      const id = crypto.randomUUID();
      const item = scaleFood(food, grams);
      await env.DB.prepare(
        `INSERT INTO entries (id, user_id, day, meal_type, position, food_id, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, user.id, day, mealType, now, food.barcode, JSON.stringify(item), now).run();

      const summary = await getDaySummary(env, user, day);
      return { logged: { id, day, mealType, ...item }, summary: summary.totals, remaining: summary.remaining };
    }

    case 'log_meal': {
      const query = v.str(args.meal, 200).trim();
      if (!query) throw new HttpError(400, 'Provide a meal id or name');
      const day = typeof args.day === 'string' && v.isDay(args.day) ? args.day : todayUtc();
      const mealType = args.meal_type ? v.mealType(args.meal_type) : 'lunch';

      const { results } = await env.DB.prepare(
        `SELECT id, data FROM meals WHERE user_id = ? OR json_extract(data, '$.shared') = 1`,
      ).bind(user.id).all<{ id: string; data: string }>();
      const qFold = fold(query);
      const hit =
        results.find((r) => r.id === query) ??
        results.find((r) => fold((JSON.parse(r.data) as { name: string }).name) === qFold) ??
        results.find((r) => fold((JSON.parse(r.data) as { name: string }).name).includes(qFold));
      if (!hit) throw new HttpError(404, `Meal "${query}" not found. Call list_meals first.`);

      const meal = JSON.parse(hit.data) as ReturnType<typeof v.meal>;
      const now = Date.now();
      const stmts = meal.foods.map(({ food, quantity }, i) => {
        const id = crypto.randomUUID();
        const item = scaleFood(food, quantity);
        return env.DB.prepare(
          `INSERT INTO entries (id, user_id, day, meal_type, position, food_id, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(id, user.id, day, mealType, now + i, food.barcode, JSON.stringify(item), now + i);
      });
      if (stmts.length) await env.DB.batch(stmts);
      const summary = await getDaySummary(env, user, day);
      return { loggedMeal: meal.name, itemsAdded: stmts.length, day, mealType, summary: summary.totals, remaining: summary.remaining };
    }

    case 'add_food': {
      const barcode = v.str(args.barcode, 200).trim() || `mcp-${crypto.randomUUID().slice(0, 8)}`;
      const food = v.food({
        barcode,
        name: args.name,
        brand: args.brand,
        servingSize: args.serving_size ?? 100,
        totalWeight: args.package_weight ?? 0,
        price: {
          amount: args.price ?? 0,
          currency: args.currency ?? 'EUR',
          store: args.store ?? '',
          date: Date.now(),
        },
        nutritionalInfo: {
          calories: args.calories,
          protein: args.protein ?? 0,
          carbs: args.carbs ?? 0,
          fat: args.fat ?? 0,
          fiber: args.fiber ?? 0,
          sugar: args.sugar ?? 0,
          sodium: args.sodium ?? 0,
        },
        source: 'manual',
      });
      food.lastUpdated = Date.now();
      await env.DB.prepare(
        `INSERT INTO foods (id, name, data, created_by, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET name = ?2, data = ?3, updated_at = ?5`,
      ).bind(food.barcode, food.name, JSON.stringify(food), user.id, food.lastUpdated).run();
      return { saved: food };
    }

    case 'get_progress': {
      const days = Math.min(90, Math.max(1, Math.round(v.num(args.days, 7))));
      const today = todayUtc();
      const from = addDays(today, -(days - 1));
      const [entriesRes, weightsRes] = await Promise.all([
        env.DB.prepare(`SELECT day, data FROM entries WHERE user_id = ? AND day BETWEEN ? AND ?`)
          .bind(user.id, from, today).all<{ day: string; data: string }>(),
        env.DB.prepare(`SELECT weight, measured_at AS date FROM weights WHERE user_id = ? ORDER BY measured_at DESC LIMIT 5`)
          .bind(user.id).all<{ weight: number; date: number }>(),
      ]);
      const byDay = new Map<string, { calories: number; protein: number; carbs: number; fat: number; fiber: number; cost: number }>();
      let currency = 'EUR';
      for (const r of entriesRes.results) {
        const item = JSON.parse(r.data);
        const d = byDay.get(r.day) ?? { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, cost: 0 };
        d.calories += v.num(item.calories);
        d.protein += v.num(item.protein);
        d.carbs += v.num(item.carbs);
        d.fat += v.num(item.fat);
        d.fiber += v.num(item.fiber);
        d.cost += v.num(item.price);
        if (item.currency) currency = item.currency;
        byDay.set(r.day, d);
      }
      const loggedDays = byDay.size;
      const sum = (k: 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'cost') =>
        [...byDay.values()].reduce((a, x) => a + x[k], 0);
      const div = loggedDays || 1;
      return {
        range: { from, to: today, days, loggedDays },
        currency,
        dailyAverage: {
          calories: Math.round(sum('calories') / div),
          protein: round1(sum('protein') / div),
          carbs: round1(sum('carbs') / div),
          fat: round1(sum('fat') / div),
          fiber: round1(sum('fiber') / div),
          cost: round2(sum('cost') / div),
        },
        totalCost: round2(sum('cost')),
        latestWeightKg: weightsRes.results[0]?.weight ?? null,
      };
    }

    case 'log_weight': {
      const weight = v.num(args.weight_kg);
      if (weight <= 0 || weight > 700) throw new HttpError(400, 'Invalid weight_kg');
      const id = crypto.randomUUID();
      const now = Date.now();
      await env.DB.prepare(`INSERT INTO weights (id, user_id, weight, measured_at) VALUES (?, ?, ?, ?)`)
        .bind(id, user.id, weight, now).run();
      return { id, weightKg: weight, date: new Date(now).toISOString() };
    }

    default:
      throw new HttpError(404, `Unknown tool: ${name}`);
  }
}

export async function handleMcp(req: Request, env: Env): Promise<Response> {
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: SECURITY_HEADERS });
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Use POST /mcp with JSON-RPC 2.0 and Authorization: Bearer <ntr_token>' },
      { status: 405, headers: { ...SECURITY_HEADERS, Allow: 'POST, DELETE' } },
    );
  }
  if (!env.DB) return errRpc(null, -32603, 'No D1 database bound as DB', 500);

  let user: User;
  try {
    await ensureSchema(env.DB);
    user = await authenticate(req, env);
    // Reject cross-origin cookie-based writes; Bearer tokens & Access service tokens are exempt.
    if (!user.viaToken && authMode(env) !== 'disabled') {
      const url = new URL(req.url);
      const origin = req.headers.get('Origin');
      const site = req.headers.get('Sec-Fetch-Site');
      if ((origin && origin !== url.origin) || (site && site !== 'same-origin' && site !== 'none')) {
        throw new HttpError(403, 'Cross-origin cookie request blocked; use a Bearer API token.');
      }
    }
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(401, 'Unauthorized');
    return Response.json({ error: err.message }, { status: err.status, headers: SECURITY_HEADERS });
  }

  let body: JsonRpcReq;
  try {
    body = (await req.json()) as JsonRpcReq;
  } catch {
    return errRpc(null, -32700, 'Invalid JSON', 400);
  }

  if (body.method === 'notifications/initialized') {
    return new Response(null, { status: 202, headers: SECURITY_HEADERS });
  }
  if (body.method === 'ping') return okRpc(body.id, {});
  if (body.method === 'initialize') {
    return okRpc(body.id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: SERVER_INFO,
      instructions: 'Nutrito personal food diary, macro, and grocery budget tracker. Use search_foods/list_meals before logging.',
    });
  }
  if (body.method === 'tools/list') {
    return okRpc(body.id, { tools: TOOLS });
  }
  if (body.method === 'tools/call') {
    const toolName = String(body.params?.name ?? '');
    const args = (body.params?.arguments ?? {}) as Record<string, any>;
    try {
      const result = await callTool(toolName, args, env, user);
      return okRpc(body.id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      });
    } catch (e) {
      const msg = e instanceof HttpError ? e.message : 'Tool execution failed';
      return okRpc(body.id, {
        isError: true,
        content: [{ type: 'text', text: msg }],
      });
    }
  }

  return errRpc(body.id, -32601, `Method not found: ${body.method ?? ''}`);
}
