import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import foodSeed from '../src/data/foods.json';
import recipeSeed from '../src/data/recipes.json';
import { addDays, dayOf, today } from '../src/day';
import { createBackup, readBackup, restoreBackup } from '../src/db/backup';
import { db } from '../src/db/db';
import { getFood, seedFoods, updateFood } from '../src/db/foods';
import { caloriesFromMacros, getGoal, setGoal, STARTING_GOAL } from '../src/db/goals';
import { deleteEntry, getDay, logFood, logManual, logRecipe } from '../src/db/log';
import { getRecipe, getRecipeNutrition, seedRecipes } from '../src/db/recipes';
import type { SeedFood, SeedRecipe } from '../src/db/types';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await seedFoods(foodSeed as SeedFood[]);
  await seedRecipes(recipeSeed as SeedRecipe[]);
});
afterEach(() => vi.useRealTimers());
const setClock = (...args: [number, number, number, number, number]) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(...args));
};

test('the day changes at 4am, not midnight', () => {
  expect(dayOf(new Date(2026, 11, 31, 3, 59))).toBe('2026-12-30');
  expect(dayOf(new Date(2026, 11, 31, 4, 0))).toBe('2026-12-31');
  expect(dayOf(new Date(2027, 0, 1, 1, 0))).toBe('2026-12-31'); // across a new year
  expect(dayOf(new Date(2027, 2, 14, 3, 30))).toBe('2027-03-13'); // clocks changed that night
});

test('moving between days', () => {
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  expect(addDays('2027-03-13', 2)).toBe('2027-03-15'); // clocks change on the 14th
});

test('a 1am snack lands on the day before', async () => {
  setClock(2026, 11, 31, 1, 0);
  await logManual('Snack', { calories: 200, protein: 1, carbs: 30, fat: 8 });
  expect((await getDay('2026-12-30')).entries).toHaveLength(1);
  expect((await getDay('2026-12-31')).entries).toHaveLength(0);
});

test('foods, recipes and quick entries add up', async () => {
  const chilli = (await getRecipe('beef-and-bean-chilli'))!;
  const perServing = (await getRecipeNutrition(chilli)).perServing.calories;
  await logFood((await getFood('egg-raw'))!, 100, '2 × 1 large');
  await logRecipe(chilli, 1.5);
  await logManual('Candy bar', { calories: 250, protein: 4, carbs: 33, fat: 12 });
  const day = await getDay(today());
  // Sorted, because the test saves all three within the same millisecond.
  expect(day.entries.map((e) => e.amount).sort()).toEqual(['1.5 servings', '2 × 1 large', 'Quick entry']);
  expect(day.macros.calories).toBeCloseTo(143 + 1.5 * perServing + 250);
  expect(day.incomplete).toContain('sugar'); // the candy bar left it blank
});

test('editing a food does not rewrite what you already ate', async () => {
  await logFood((await getFood('banana'))!, 100);
  await updateFood('banana', { per100g: { calories: 500, protein: 0, carbs: 0, fat: 0 } });
  expect((await getDay(today())).macros.calories).toBeCloseTo(89);
});

test('bad entries are rejected, and entries can be removed', async () => {
  await expect(logFood((await getFood('banana'))!, 0)).rejects.toThrow();
  await expect(logRecipe((await getRecipe('beef-and-bean-chilli'))!, NaN)).rejects.toThrow();
  await expect(logManual('X', { calories: -5, protein: 0, carbs: 0, fat: 0 })).rejects.toThrow();
  const { id } = await logFood((await getFood('banana'))!, 100);
  await deleteEntry(id);
  expect((await getDay(today())).entries).toEqual([]);
});

test('goals carry over, and changing them leaves past days alone', async () => {
  expect(await getGoal()).toMatchObject(STARTING_GOAL);
  setClock(2027, 0, 10, 12, 0);
  await setGoal({ ...STARTING_GOAL, calories: 2400 });
  expect((await getGoal('2027-01-09')).calories).toBe(2550);
  expect((await getGoal('2027-01-10')).calories).toBe(2400);
  expect((await getGoal('2027-06-01')).calories).toBe(2400);
  await expect(setGoal({ ...STARTING_GOAL, fat: 0 })).rejects.toThrow('fat');
  expect(caloriesFromMacros(STARTING_GOAL)).toBe(2735);
});

test('a backup restores everything', async () => {
  await logManual('Lunch', { calories: 700, protein: 40, carbs: 60, fat: 30 });
  await updateFood('banana', { name: 'My banana' });
  await setGoal({ ...STARTING_GOAL, calories: 2400 });
  const before = await createBackup();
  const file = JSON.stringify(before);

  await Promise.all(db.tables.map((t) => t.clear()));
  await restoreBackup(readBackup(file));
  expect((await createBackup()).tables).toEqual(before.tables);
});

test('a wrong file is refused', () => {
  expect(() => readBackup('hello')).toThrow('not a backup');
  expect(() => readBackup('{"format":"other"}')).toThrow('not a backup');
  expect(() => readBackup('{"format":"food-tracker-backup","version":1,"tables":{"foods":[{}]}}')).toThrow('damaged');
});
