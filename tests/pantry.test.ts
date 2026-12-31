import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import foodSeed from '../src/data/foods.json';
import recipeSeed from '../src/data/recipes.json';
import { today } from '../src/day';
import { createBackup, readBackup, restoreBackup } from '../src/db/backup';
import { db } from '../src/db/db';
import { getFood, seedFoods } from '../src/db/foods';
import { addRecipesToList, addToList, buyList, discardList, setListAmount } from '../src/db/grocery';
import { deleteEntry, logFood } from '../src/db/log';
import { addToPantry, cookRecipe, pantryAmounts, putBack, setPantry } from '../src/db/pantry';
import { getRecipe, seedRecipes } from '../src/db/recipes';
import type { SeedFood, SeedRecipe } from '../src/db/types';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await seedFoods(foodSeed as SeedFood[]);
  await seedRecipes(recipeSeed as SeedRecipe[]);
});
const chilli = async () => (await getRecipe('beef-and-bean-chilli'))!; // 800 g beef, 800 g cooked rice, 200 g onion
const food = async (id: string) => (await getFood(id))!;
const have = async (id: string) => (await pantryAmounts()).get(id);
const listed = async (id: string) => db.groceries.get(id);

test('every buyAs points at a real food that is not itself converted', async () => {
  for (const f of foodSeed as SeedFood[]) {
    if (!f.buyAs) continue;
    expect(f.buyAs.ratio).toBeGreaterThan(0);
    expect(await getFood(f.buyAs.foodId), f.name).toBeDefined();
    expect((await getFood(f.buyAs.foodId))!.buyAs).toBeUndefined();
  }
});

test('cooking takes out the whole batch, with rice at its dry weight', async () => {
  await setPantry('ground-beef-90-raw', 1000);
  await setPantry('white-rice-dry', 1000);
  await setPantry('onion-raw', 150);
  const { taken, short } = await cookRecipe(await chilli(), 4);
  expect(await have('ground-beef-90-raw')).toBe(200);
  expect(await have('white-rice-dry')).toBe(712); // 800 g cooked = 288 g dry
  expect(await have('onion-raw')).toBeUndefined(); // used up, never negative
  expect(short).toContainEqual({ foodId: 'onion-raw', grams: 50 });
  await putBack(taken); // undo
  expect(await have('ground-beef-90-raw')).toBe(1000);
  expect(await have('onion-raw')).toBe(150);
});

test('cooking half a batch takes half', async () => {
  await setPantry('ground-beef-90-raw', 1000);
  await cookRecipe(await chilli(), 2);
  expect(await have('ground-beef-90-raw')).toBe(600);
});

test('logging takes from the pantry only when asked, and removing puts it back', async () => {
  await setPantry('egg-raw', 120);
  await logFood(await food('egg-raw'), 50, '1 large', today(), false);
  expect(await have('egg-raw')).toBe(120);
  const entry = await logFood(await food('egg-hard-boiled'), 150, '3 × 1 large', today(), true);
  expect(await have('egg-raw')).toBeUndefined();
  expect(entry.fromPantry).toEqual({ foodId: 'egg-raw', grams: 120 }); // only what was there
  await deleteEntry(entry.id);
  expect(await have('egg-raw')).toBe(120);
});

test('the list buys only what the pantry lacks', async () => {
  await setPantry('ground-beef-90-raw', 300);
  await setPantry('onion-raw', 500);
  await addRecipesToList([{ recipe: await chilli(), batches: 1 }]);
  expect(await listed('ground-beef-90-raw')).toMatchObject({ needed: 800, grams: 500 });
  expect(await listed('onion-raw')).toMatchObject({ needed: 200, grams: 0 });
  expect(await listed('white-rice-dry')).toMatchObject({ grams: 288 });
  expect(await listed('white-rice-cooked')).toBeUndefined();
});

test('adding more recipes keeps edits and never counts the pantry twice', async () => {
  await setPantry('onion-raw', 300);
  const plan = [{ recipe: await chilli(), batches: 1 }];
  await addRecipesToList(plan);
  await setListAmount('ground-beef-90-raw', 1000); // the pack was bigger
  await addRecipesToList(plan);
  expect((await listed('onion-raw'))!.grams).toBe(100); // 400 needed, 300 at home
  expect((await listed('ground-beef-90-raw'))!.grams).toBe(1800);
  await expect(addRecipesToList([])).rejects.toThrow('Pick at least one');
});

test('nothing reaches the pantry until you say so', async () => {
  const plan = [{ recipe: await chilli(), batches: 2 }];
  await addRecipesToList(plan);
  await discardList();
  expect((await pantryAmounts()).size).toBe(0);

  await addRecipesToList(plan);
  await addToList(await food('banana'), 236);
  await setListAmount('olive-oil', 0); // removed by hand
  await buyList();
  expect(await have('ground-beef-90-raw')).toBe(1600);
  expect(await have('banana')).toBe(236);
  expect(await have('olive-oil')).toBeUndefined();
  expect(await db.groceries.count()).toBe(0);
});

test('hand-added cooked food is stored as raw', async () => {
  await addToPantry(await food('white-rice-cooked'), 100);
  await addToPantry(await food('white-rice-dry'), 64);
  expect(await have('white-rice-dry')).toBe(100);
});

test('backups include the pantry, and older ones still restore', async () => {
  await setPantry('banana', 100);
  const now = await createBackup();
  const old = JSON.parse(JSON.stringify(now));
  old.version = 1;
  delete old.tables.pantry;
  delete old.tables.groceries;
  await restoreBackup(readBackup(JSON.stringify(old)));
  expect((await pantryAmounts()).size).toBe(0);
  await restoreBackup(readBackup(JSON.stringify(now)));
  expect(await have('banana')).toBe(100);
});
