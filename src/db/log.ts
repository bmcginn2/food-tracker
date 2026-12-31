// Every read or write of the log goes through this file.
import { today } from '../day';
import { db } from './db';
import {
  macrosForGrams, missingNutrients, scaleMacros, sumMacros, type MacroTotal,
} from './nutrition';
import { putBack, takeFromPantry } from './pantry';
import { getRecipeNutrition } from './recipes';
import type { Food, LogEntry, Macros, OptionalNutrient, Recipe } from './types';

type NewEntry = Omit<LogEntry, 'id' | 'loggedAt'>;

function positive(n: number, what: string): void {
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${what} must be more than 0`);
}

async function save(entry: NewEntry): Promise<LogEntry> {
  const saved: LogEntry = { ...entry, id: crypto.randomUUID(), loggedAt: Date.now() };
  await db.log.add(saved);
  return saved;
}

/** `amount` is the wording to show, such as "2 × 1 large". Grams do the arithmetic. */
export async function logFood(
  food: Food, grams: number, amount = `${grams} g`, day = today(), fromPantry = false,
) {
  positive(grams, 'Amount');
  // One transaction, so the log and the pantry can never disagree.
  return db.transaction('rw', db.log, db.pantry, db.foods, async () => {
    const { taken } = fromPantry ? await takeFromPantry([{ foodId: food.id, grams }]) : { taken: [] };
    return save({
      day, type: 'food', sourceId: food.id, name: food.name, amount,
      macros: macrosForGrams(food.per100g, grams),
      incomplete: missingNutrients(food.per100g),
      ...(taken.length && { fromPantry: taken[0] }),
    });
  });
}

export async function logRecipe(recipe: Recipe, servings: number, day = today()) {
  positive(servings, 'Servings');
  const { perServing, incomplete } = await getRecipeNutrition(recipe);
  return save({
    day, type: 'recipe', sourceId: recipe.id, name: recipe.name,
    amount: `${servings} serving${servings === 1 ? '' : 's'}`,
    macros: scaleMacros(perServing, servings),
    incomplete,
  });
}

/** For restaurant meals and one-offs. The macros are for everything eaten, not per 100 g. */
export async function logManual(name: string, macros: Macros, day = today()) {
  if (!name.trim()) throw new Error('Name is required');
  for (const value of Object.values(macros)) {
    if (!Number.isFinite(value) || value < 0) throw new Error('Numbers must be 0 or more');
  }
  return save({
    day, type: 'manual', name: name.trim(), amount: 'Quick entry', macros,
    incomplete: missingNutrients(macros),
  });
}

/** Unlike foods, nothing points at a log entry, so this really deletes it. */
export function deleteEntry(id: string): Promise<void> {
  return db.transaction('rw', db.log, db.pantry, async () => {
    const entry = await db.log.get(id);
    if (entry?.fromPantry) await putBack([entry.fromPantry]);
    await db.log.delete(id);
  });
}

export interface DayLog extends MacroTotal {
  entries: LogEntry[];
}

export async function getDay(day: string): Promise<DayLog> {
  const entries = await db.log.where('day').equals(day).sortBy('loggedAt');
  return { entries, ...totalEntries(entries) };
}

/** Adds up entries, and lists nutrients that any of them had no figure for. */
export function totalEntries(entries: LogEntry[]): MacroTotal {
  const total = sumMacros(entries.map((e) => e.macros));
  const incomplete = new Set<OptionalNutrient>([
    ...total.incomplete,
    ...entries.flatMap((e) => e.incomplete),
  ]);
  return { macros: total.macros, incomplete: [...incomplete] };
}
