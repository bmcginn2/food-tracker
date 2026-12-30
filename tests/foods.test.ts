// fake-indexeddb stands in for the browser's database so tests run in Node.
import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import seed from '../src/data/foods.json';
import { db } from '../src/db/db';
import {
  addFood, archiveFood, getFood, searchFoods, seedFoods, updateFood, validateFood,
} from '../src/db/foods';
import { macrosForGrams, per100gFromLabel } from '../src/db/nutrition';
import type { FoodInput, SeedFood } from '../src/db/types';

const foods = seed as SeedFood[];
const bar: FoodInput = {
  name: 'Protein bar',
  category: 'other',
  per100g: { calories: 350, protein: 33, carbs: 40, fat: 12 },
  portions: [{ label: '1 bar', grams: 60 }],
};

beforeEach(async () => {
  await db.foods.clear();
  await seedFoods(foods);
});

test('every food in foods.json is valid and has a unique id', () => {
  for (const f of foods) expect(validateFood(f), f.name).toEqual([]);
  expect(new Set(foods.map((f) => f.id)).size).toBe(foods.length);
});

test('seeding twice does not create duplicates', async () => {
  await seedFoods(foods);
  expect(await db.foods.count()).toBe(foods.length);
});

test('a fix in foods.json reaches foods you have not edited', async () => {
  const banana = foods.find((f) => f.id === 'banana')!;
  await seedFoods([{ ...banana, name: 'Banana, fixed' }]);
  expect((await getFood('banana'))?.name).toBe('Banana, fixed');
});

test('your own edits survive the next launch', async () => {
  await updateFood('banana', { name: 'My banana' });
  await seedFoods(foods);
  expect((await getFood('banana'))?.name).toBe('My banana');
});

test('archived foods leave search but can still be looked up', async () => {
  await archiveFood('banana');
  await seedFoods(foods);
  expect(await searchFoods('banana')).toEqual([]);
  expect((await getFood('banana'))?.name).toBe('Banana');
});

test('search matches words in any order', async () => {
  const ids = (await searchFoods('raw chicken')).map((f) => f.id);
  expect(ids).toEqual(['chicken-breast-raw', 'chicken-thigh-raw']);
});

test('added foods can be found, and bad ones are rejected', async () => {
  const added = await addFood(bar);
  expect((await searchFoods('protein bar'))[0].id).toBe(added.id);
  await expect(addFood({ ...bar, name: ' ' })).rejects.toThrow('Name is required');
  await expect(updateFood(added.id, { per100g: { ...bar.per100g, fat: 80 } })).rejects.toThrow();
});

test('macros scale by weight, and unknown stays unknown', async () => {
  const egg = await getFood('egg-raw');
  expect(macrosForGrams(egg!.per100g, 50).calories).toBeCloseTo(71.5);
  const shrimp = await getFood('shrimp-raw');
  expect(macrosForGrams(shrimp!.per100g, 85).sugar).toBeUndefined();
  expect(() => macrosForGrams(egg!.per100g, 0)).toThrow();
});

test('a package label converts to per 100 g', () => {
  const m = per100gFromLabel({ calories: 210, protein: 20, carbs: 24, fat: 7 }, 60);
  expect(m.calories).toBeCloseTo(350);
  expect(m.protein).toBeCloseTo(33.33, 1);
});
