// What you have at home. Every read or write of the pantry goes through this file.
import { db } from './db';
import type { Food, PantryItem, Recipe } from './types';

const tidy = (grams: number) => Math.round(grams * 10) / 10;

/**
 * Turns foods into what you'd find in the pantry: cooked rice becomes dry rice, at its
 * dry weight. Also merges repeats, so each food appears once.
 */
export async function asPantryItems(items: PantryItem[]): Promise<PantryItem[]> {
  const foods = await db.foods.bulkGet(items.map((i) => i.foodId));
  const totals = new Map<string, number>();
  items.forEach((item, i) => {
    const buyAs = foods[i]?.buyAs;
    const foodId = buyAs?.foodId ?? item.foodId;
    totals.set(foodId, (totals.get(foodId) ?? 0) + item.grams * (buyAs?.ratio ?? 1));
  });
  return [...totals].map(([foodId, grams]) => ({ foodId, grams: tidy(grams) }));
}

/** How many grams of each food you have. Foods you don't have are absent. */
export async function pantryAmounts(): Promise<Map<string, number>> {
  return new Map((await db.pantry.toArray()).map((i) => [i.foodId, i.grams]));
}

/** Sets an exact amount. 0 removes the food. */
export async function setPantry(foodId: string, grams: number): Promise<void> {
  if (!Number.isFinite(grams) || grams < 0) throw new Error('Amount must be 0 or more');
  if (tidy(grams) === 0) await db.pantry.delete(foodId);
  else await db.pantry.put({ foodId, grams: tidy(grams) });
}

/** Adds amounts that are already in pantry terms, such as an undo. */
export async function putBack(items: PantryItem[]): Promise<void> {
  await db.transaction('rw', db.pantry, async () => {
    for (const { foodId, grams } of items) {
      await setPantry(foodId, ((await db.pantry.get(foodId))?.grams ?? 0) + grams);
    }
  });
}

/** Adds food by hand. Cooked foods are stored as their uncooked version. */
export async function addToPantry(food: Food, grams: number): Promise<void> {
  await putBack(await asPantryItems([{ foodId: food.id, grams }]));
}

export interface Taken {
  taken: PantryItem[]; // what actually came out
  short: PantryItem[]; // what the pantry didn't have enough of
}

/** Takes what it can. The pantry never goes below zero. */
export async function takeFromPantry(items: PantryItem[]): Promise<Taken> {
  return db.transaction('rw', db.pantry, db.foods, async () => {
    const result: Taken = { taken: [], short: [] };
    for (const { foodId, grams } of await asPantryItems(items)) {
      const have = (await db.pantry.get(foodId))?.grams ?? 0;
      const taken = Math.min(have, grams);
      if (taken > 0) {
        await setPantry(foodId, have - taken);
        result.taken.push({ foodId, grams: taken });
      }
      if (tidy(grams - taken) > 0) result.short.push({ foodId, grams: tidy(grams - taken) });
    }
    return result;
  });
}

/** Cooking uses up the ingredients straight away, however many days the food then lasts. */
export async function cookRecipe(recipe: Recipe, servings: number): Promise<Taken> {
  if (!Number.isFinite(servings) || servings <= 0) throw new Error('Servings must be more than 0');
  const part = servings / recipe.servings;
  return takeFromPantry(recipe.ingredients.map((i) => ({ foodId: i.foodId, grams: i.grams * part })));
}
