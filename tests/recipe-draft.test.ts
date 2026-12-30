import 'fake-indexeddb/auto';
import { beforeAll, expect, test } from 'vitest';
import usdaRows from '../public/usda.json';
import foodSeed from '../src/data/foods.json';
import { addFood, seedFoods } from '../src/db/foods';
import type { SeedFood } from '../src/db/types';
import { searchRows } from '../src/db/usda';
import { chooseFood, draftFromText, rowGrams, rowProblem, suggestFoods, toIngredients } from '../src/recipe-draft';
import { parseIngredientLine } from '../src/text';

const rows = usdaRows as unknown as Parameters<typeof searchRows>[0];
beforeAll(() => seedFoods(foodSeed as SeedFood[]));

test.each([
  ['800 g ground beef', { name: 'ground beef', quantity: 800, unit: 'g' }],
  ['- Onion, raw: 1,200g', { name: 'Onion, raw', quantity: 1200, unit: 'g' }],
  ['Milk, 2%: 30g -> 120g', { name: 'Milk, 2%', quantity: 120, unit: 'g' }],
  ['Lean ground beef, 90% lean, raw: 800g', { name: 'Lean ground beef, 90% lean, raw', quantity: 800, unit: 'g' }],
  ['1.5 lbs chicken thigh', { name: 'chicken thigh', quantity: 1.5, unit: 'lb' }],
  ['1 1/2 cups of rice', { name: 'rice', quantity: 1.5, measure: 'cup' }],
  ['½ tsp salt', { name: 'salt', quantity: 0.5, measure: 'tsp' }],
  ['2 fl oz lime juice', { name: 'lime juice', quantity: 2, measure: 'fl oz' }],
  ['2 large eggs', { name: 'eggs', quantity: 2, measure: 'large' }],
  ['3 cloves garlic', { name: 'garlic', quantity: 3, measure: 'clove' }],
  ['2 garlic bulbs', { name: 'garlic bulbs', quantity: 2 }],
  ['salt to taste', { name: 'salt to taste' }],
])('reads "%s"', (line, expected) => {
  expect(parseIngredientLine(line)).toEqual(expected);
});

test('blank lines are ignored', () => expect(parseIngredientLine('  ')).toBeUndefined());

test('a food is chosen automatically only when the words are the same', async () => {
  const [exact, vague] = await draftFromText('800 g Ground beef, 90% lean, raw\n\n500 g ground beef');
  expect(exact.food?.id).toBe('ground-beef-90-raw');
  expect(rowGrams(exact)).toBe(800);
  expect(vague.food).toBeUndefined(); // raw or cooked? You decide.
  expect(rowProblem(vague)).toContain('No exact match');
  expect((await suggestFoods(vague.text)).map((f) => f.id)).toContain('ground-beef-90-raw');
});

test('cups and counts become grams using the portions of the food', async () => {
  const [eggs, milk, onion] = await draftFromText('2 large eggs\n1 1/2 cups milk, 2%\n2 cups Onion, raw');
  const egg = (await suggestFoods('Egg, whole, raw'))[0];
  expect(rowGrams(chooseFood(eggs, egg))).toBe(100);
  expect(rowGrams(milk)).toBe(366);
  expect(rowGrams(onion)).toBe(320); // "1 cup, chopped" is the only cup listed
});

test('unfinished rows have no weight and say why', async () => {
  const [row] = await draftFromText('2 cups Banana');
  expect(rowGrams({ ...row, quantity: '' })).toBeUndefined();
  expect(rowProblem({ ...row, quantity: '' })).toBe('Enter an amount.');
  expect(rowProblem({ ...row, unit: '' })).toBe('Choose a unit.');
  expect(toIngredients([{ ...row, unit: '' }])).toEqual([]);
});

test('USDA search finds foods and leaves unknown values out', async () => {
  const [cod] = searchRows(rows, 'cod atlantic raw');
  expect(cod.name).toBe('Fish, cod, Atlantic, raw');
  expect(cod.category).toBe('seafood');
  expect((await addFood(cod)).usdaId).toBe('15015');
  expect(searchRows(rows, 'quinoa uncooked')[0].per100g).not.toHaveProperty('sugar');
  expect(searchRows(rows, '')).toEqual([]);
});
