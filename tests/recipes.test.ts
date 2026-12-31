import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { beforeEach, expect, test } from 'vitest';
import foodSeed from '../src/data/foods.json';
import recipeSeed from '../src/data/recipes.json';
import { db, FoodTrackerDB } from '../src/db/db';
import { archiveFood, seedFoods, updateFood } from '../src/db/foods';
import {
  addRecipe, archiveRecipe, getRecipe, getRecipeNutrition, searchRecipes, seedRecipes,
  updateRecipe, validateRecipe,
} from '../src/db/recipes';
import type { RecipeInput, SeedFood, SeedRecipe } from '../src/db/types';

const recipes = recipeSeed as SeedRecipe[];
const eggsOnToast: RecipeInput = {
  name: 'Eggs on toast',
  servings: 2,
  ingredients: [
    { foodId: 'egg-raw', grams: 200 }, // 286 kcal
    { foodId: 'bread-white', grams: 100 }, // 266 kcal
  ],
  steps: [],
};

beforeEach(async () => {
  await db.foods.clear();
  await db.recipes.clear();
  await seedFoods(foodSeed as SeedFood[]);
  await seedRecipes(recipes);
});

test('every recipe in recipes.json is valid and all its foods exist', async () => {
  for (const r of recipes) {
    expect(validateRecipe(r), r.name).toEqual([]);
    await getRecipeNutrition(r); // throws if a food id is wrong
  }
  expect(new Set(recipes.map((r) => r.id)).size).toBe(recipes.length);
});

test('nutrition adds up and splits into servings', async () => {
  const n = await getRecipeNutrition(eggsOnToast);
  expect(n.batch.calories).toBeCloseTo(552);
  expect(n.perServing.calories).toBeCloseTo(276);
  expect(n.per100gCooked).toBeUndefined();
  const weighed = await getRecipeNutrition({ ...eggsOnToast, cookedGrams: 276 });
  expect(weighed.per100gCooked!.calories).toBeCloseTo(200);
});

test('correcting a food corrects the recipes that use it', async () => {
  await updateFood('egg-raw', { per100g: { calories: 100, protein: 12, carbs: 1, fat: 9 } });
  const n = await getRecipeNutrition(eggsOnToast);
  expect(n.batch.calories).toBeCloseTo(466);
  expect(n.incomplete).toEqual(['fiber', 'sugar', 'sodium']); // the new egg has none of these
});

test('hiding a food does not break its recipes', async () => {
  await archiveFood('egg-raw');
  expect((await getRecipeNutrition(eggsOnToast)).batch.calories).toBeCloseTo(552);
});

test('add, edit and archive a recipe', async () => {
  const { id } = await addRecipe(eggsOnToast);
  await updateRecipe(id, { servings: 1 });
  expect((await getRecipe(id))?.servings).toBe(1);
  await archiveRecipe(id);
  expect(await searchRecipes('toast')).toEqual([]);
  expect(await getRecipe(id)).toBeDefined();
});

test('bad recipes are rejected', async () => {
  await expect(addRecipe({ ...eggsOnToast, servings: 0 })).rejects.toThrow('Servings');
  await expect(
    addRecipe({ ...eggsOnToast, ingredients: [{ foodId: 'unicorn', grams: 5 }] }),
  ).rejects.toThrow('unicorn');
  await expect(updateRecipe('beef-and-bean-chilli', { ingredients: [] })).rejects.toThrow();
});

test('a phone with the old version 1 database keeps its foods', async () => {
  const old = new Dexie('upgrade-test');
  old.version(1).stores({ foods: 'id' });
  await old.table('foods').add({ id: 'mine', name: 'My food' });
  old.close();

  const upgraded = new FoodTrackerDB('upgrade-test');
  expect((await upgraded.foods.get('mine'))?.name).toBe('My food');
  expect(await upgraded.recipes.count()).toBe(0);
  upgraded.close();
});
