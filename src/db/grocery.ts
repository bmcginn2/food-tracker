// The current grocery list. Nothing here touches the pantry until buyList() is called.
import { db } from './db';
import { asPantryItems, pantryAmounts, putBack } from './pantry';
import type { Food, GroceryItem, Recipe } from './types';

export interface PlannedRecipe {
  recipe: Recipe;
  batches: number;
}

const shortfall = (needed: number, have: number) => Math.max(0, needed - have);
const tidy = (grams: number) => Math.round(grams * 10) / 10;

/**
 * Adds recipes to the list, buying only what the pantry lacks. Can be used again on an
 * existing list: amounts you edited are kept, and the pantry is never counted twice.
 */
export async function addRecipesToList(plan: PlannedRecipe[]): Promise<void> {
  const ingredients = plan.flatMap(({ recipe, batches }) =>
    recipe.ingredients.map((i) => ({ foodId: i.foodId, grams: i.grams * batches })));
  if (!ingredients.length) throw new Error('Pick at least one recipe');

  await db.transaction('rw', db.groceries, db.pantry, db.foods, async () => {
    const have = await pantryAmounts();
    for (const { foodId, grams } of await asPantryItems(ingredients)) {
      const row = (await db.groceries.get(foodId)) ?? { foodId, grams: 0, needed: 0 };
      const stock = have.get(foodId) ?? 0;
      const needed = tidy(row.needed + grams);
      const extra = shortfall(needed, stock) - shortfall(row.needed, stock);
      await db.groceries.put({ foodId, needed, grams: tidy(row.grams + extra) });
    }
  });
}

/** For things no recipe needs. */
export async function addToList(food: Food, grams: number): Promise<void> {
  await db.transaction('rw', db.groceries, db.foods, async () => {
    const [item] = await asPantryItems([{ foodId: food.id, grams }]);
    const row = await db.groceries.get(item.foodId);
    await db.groceries.put({
      foodId: item.foodId, needed: row?.needed ?? 0, grams: tidy((row?.grams ?? 0) + item.grams),
    });
  });
}

/** 0 means "not buying". The line stays if a recipe needs it, so you can change your mind. */
export async function setListAmount(foodId: string, grams: number): Promise<void> {
  if (!Number.isFinite(grams) || grams < 0) throw new Error('Amount must be 0 or more');
  // A transaction, so tapping "Add to pantry" right after an edit waits for the edit.
  await db.transaction('rw', db.groceries, async () => {
    const row = await db.groceries.get(foodId);
    if (!row) return;
    if (grams === 0 && row.needed === 0) await db.groceries.delete(foodId);
    else await db.groceries.put({ ...row, grams: tidy(grams) });
  });
}

export function getList(): Promise<GroceryItem[]> {
  return db.groceries.toArray();
}

export function discardList(): Promise<void> {
  return db.groceries.clear();
}

/** "Add to pantry": moves everything being bought, then clears the list. */
export async function buyList(): Promise<number> {
  return db.transaction('rw', db.groceries, db.pantry, async () => {
    const bought = (await db.groceries.toArray()).filter((i) => i.grams > 0);
    await putBack(bought.map(({ foodId, grams }) => ({ foodId, grams })));
    await db.groceries.clear();
    return bought.length;
  });
}
