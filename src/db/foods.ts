// Every read or write of the foods table goes through this file.
import { db } from './db';
import { seedTable } from './seed';
import { CATEGORIES, type Food, type FoodInput, type SeedFood } from './types';

/** Returns a list of problems. An empty list means the food is fine. */
export function validateFood(food: FoodInput): string[] {
  const problems: string[] = [];
  const m = food.per100g;

  if (!food.name.trim()) problems.push('Name is required');
  if (!CATEGORIES.includes(food.category)) problems.push(`Unknown category "${food.category}"`);

  for (const key of ['calories', 'protein', 'carbs', 'fat'] as const) {
    if (!Number.isFinite(m[key]) || m[key] < 0) problems.push(`${key} must be 0 or more`);
  }
  for (const key of ['fiber', 'sugar', 'sodium'] as const) {
    const value = m[key];
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      problems.push(`${key} must be 0 or more, or left blank`);
    }
  }

  // These catch the classic mistake: typing per-serving numbers as per 100 g.
  // Pure fat is about 900 kcal per 100 g, so nothing can be higher.
  if (m.calories > 910) problems.push('Over 910 kcal per 100 g is not possible');
  // Small allowance for rounding on package labels.
  if (m.protein + m.carbs + m.fat > 105) {
    problems.push('Protein, carbs and fat add up to more than 100 g per 100 g');
  }

  for (const p of food.portions) {
    if (!p.label.trim() || !Number.isFinite(p.grams) || p.grams <= 0) {
      problems.push('Each portion needs a label and a weight above 0');
    }
  }
  return problems;
}

function assertValid(food: FoodInput): void {
  const problems = validateFood(food);
  if (problems.length) throw new Error(problems.join('. '));
}

export function seedFoods(seed: SeedFood[]): Promise<void> {
  return seedTable(db.foods, seed);
}

/** Works for archived foods too, so old recipes and logs never break. */
export function getFood(id: string): Promise<Food | undefined> {
  return db.foods.get(id);
}

/** Every word typed must appear in the name or brand. Empty text lists everything. */
export async function searchFoods(text = ''): Promise<Food[]> {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  // Loading the whole table is fine here: it is hundreds of small records.
  const all = await db.foods.toArray();
  const startsWithText = (f: Food) =>
    words.length > 0 && f.name.toLowerCase().startsWith(words[0]) ? 0 : 1;

  return all
    .filter((f) => {
      const haystack = `${f.name} ${f.brand ?? ''}`.toLowerCase();
      return !f.archived && words.every((w) => haystack.includes(w));
    })
    .sort((a, b) => startsWithText(a) - startsWithText(b) || a.name.localeCompare(b.name));
}

export async function addFood(input: FoodInput): Promise<Food> {
  assertValid(input);
  const food: Food = {
    ...input,
    name: input.name.trim(),
    id: crypto.randomUUID(),
    edited: true,
    archived: false,
  };
  await db.foods.add(food); // add = insert only, fails if the id exists
  return food;
}

export async function updateFood(id: string, changes: Partial<FoodInput>): Promise<void> {
  await db.transaction('rw', db.foods, async () => {
    const current = await db.foods.get(id);
    if (!current) throw new Error(`No food with id "${id}"`);
    const next: Food = { ...current, ...changes, edited: true };
    assertValid(next);
    await db.foods.put(next);
  });
}

/** Hides a food from search. Recipes may still point at it, so it is never erased. */
export async function archiveFood(id: string): Promise<void> {
  const changed = await db.foods.update(id, { archived: true, edited: true });
  if (!changed && !(await db.foods.get(id))) throw new Error(`No food with id "${id}"`);
}
