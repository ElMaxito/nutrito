// Seeds a local instance (npm run dev:api) with a week of diary data, items, goals, weight and a saved meal.
const BASE = process.env.BASE_URL ?? 'http://localhost:8788';
const B = `${BASE}/api`;
const put = (p, b) => fetch(B + p, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
const post = (p, b) => fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
const foods = [
  ['4011', 'Nudeln Pasta aus 100% Kichererbsen', 'Rewe Bio', 364, 22.4, 51.2, 6.4, 11, 250, 2.64, 125],
  ['4012', 'Gemüsezwiebeln', '', 28, 1, 5, 0.1, 1.8, 1000, 6.0, 100],
  ['4013', 'Bio Knoblauch', 'Rewe Bio', 140, 6, 28, 0.5, 2, 100, 1.4, 5],
  ['4014', 'My Veggie Tofu geräuchert', 'Veggie', 188, 20.6, 1.1, 10.9, 2, 175, 1.2, 175],
  ['4015', 'Haferflocken zart', 'Ja!', 372, 13.5, 58.7, 7, 10, 500, 0.59, 60],
  ['4016', 'Sojadrink ungesüßt', 'Alpro', 33, 3.3, 0.1, 1.8, 0.6, 1000, 1.99, 250],
  ['4017', 'Linsen rot', 'Müller', 346, 24, 51, 1.5, 11, 500, 2.29, 80],
];
for (const [id, name, brand, kcal, p, c, f, fib, weight, price, portion] of foods)
  await put('/foods/' + id, {
    name, brand, totalWeight: weight, servingSize: portion, price: { amount: price, currency: 'EUR' },
    nutritionalInfo: { calories: kcal, protein: p, carbs: c, fat: f, fiber: fib, sugar: 2 },
  });
const cat = await fetch(B + '/foods').then((r) => r.json());
const byId = Object.fromEntries(cat.map((f) => [f.barcode, f]));
const item = (id, g) => {
  const fd = byId[id];
  const r = g / 100;
  const n = fd.nutritionalInfo;
  return {
    foodId: id, name: fd.name, servingSize: g, servingUnit: 'g', calories: n.calories * r, protein: n.protein * r,
    carbs: n.carbs * r, fat: n.fat * r, fiber: n.fiber * r, sugar: n.sugar * r, sodium: 0, price: (fd.price.amount * g) / fd.totalWeight, currency: 'EUR',
  };
};
const today = new Date();
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const entries = [];
let n = 0;
const add = (day, meal, id, g) =>
  entries.push({ id: `seed-${n++}`, day, mealType: meal, position: n, createdAt: Date.now() - 86400000 * 2 + n, item: item(id, g) });
const t = key(today);
add(t, 'breakfast', '4011', 125);
add(t, 'breakfast', '4012', 100);
add(t, 'breakfast', '4013', 5);
add(t, 'breakfast', '4014', 175);
for (let i = 1; i < 9; i++) {
  const d = new Date(today);
  d.setDate(d.getDate() - i);
  const k = key(d);
  if (i === 4) continue;
  add(k, 'breakfast', '4015', 60 + i * 5);
  add(k, 'breakfast', '4016', 250);
  add(k, 'lunch', '4017', 80 + i * 4);
  add(k, 'dinner', '4011', 125);
  add(k, 'dinner', '4014', 150 + i * 5);
}
console.log(await post('/entries', { entries }));
await put('/goal', { macros: { protein: 150, carbs: 173, fat: 79, fiber: 30 } });
for (let i = 0; i < 10; i++) await put('/weights/w' + i, { weight: 78 - i * 0.15 + (i % 3) * 0.1, date: Date.now() - (9 - i) * 3 * 86400000 });
await put('/meals/m1', {
  name: 'Kichererbsen-Pasta mit Tofu',
  description: 'Quick high-protein dinner',
  foods: [{ food: byId['4011'], quantity: 125 }, { food: byId['4014'], quantity: 175 }, { food: byId['4012'], quantity: 100 }],
});
console.log('seeded', entries.length);
await put('/meals/m2', {
  name: 'Oats with soy milk',
  description: 'Breakfast, ready in two minutes',
  foods: [{ food: byId['4015'], quantity: 70 }, { food: byId['4016'], quantity: 250 }],
});
await put('/meals/m3', {
  name: 'Red lentil dal',
  description: 'Cheap, high in fiber',
  foods: [{ food: byId['4017'], quantity: 100 }, { food: byId['4012'], quantity: 100 }, { food: byId['4013'], quantity: 10 }],
});
