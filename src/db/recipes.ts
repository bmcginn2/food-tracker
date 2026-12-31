// Every read or write of the recipes table goes through this file.
import { db } from './db';
import { divideMacros, macrosForGrams, sumMacros, type MacroTotal } from './nutrition';
import { seedTable } from './seed';
import type { Macros, Recipe, RecipeInput, SeedRecipe } from './types';

/** Returns a list of problems. An empty list means the recipe is fine. */
export function validateRecipe(recipe: RecipeInput): string[] {
  const problems: string[] = [];
  const positive = (n: number) => Number.isFinite(n) && n > 0;

  if (!recipe.name.trim()) problems.push('Name is required');
  if (!positive(recipe.servings)) problems.push('Servings must be more than 0');
  if (!recipe.ingredients.length) problems.push('Add at least one ingredient');
  if (recipe.ingredients.some((i) => !positive(i.grams))) {
    problems.push('Each ingredient needs a weight above 0');
  }
  if (recipe.cookedGrams !== undefined && !positive(recipe.cookedGrams)) {
    problems.push('Cooked weight must be more than 0, or left blank');
  }
  return problems;
}

/** Looks up the food behind each ingredient, and complains if one doesn't exist. */
async function loadFoods(recipe: RecipeInput) {
  const foods = await db.foods.bulkGet(recipe.ingredients.map((i) => i.foodId));
  return foods.map((food, i) => {
    if (!food) throw new Error(`${recipe.name}: no food with id "${recipe.ingredients[i].foodId}"`);
    return food;
  });
}

async function assertValid(recipe: RecipeInput): Promise<void> {
  const problems = validateRecipe(recipe);
  if (problems.length) throw new Error(problems.join('. '));
  await loadFoods(recipe);
}

export interface RecipeNutrition {
  batch: Macros;
  perServing: Macros;
  per100gCooked?: Macros; // only when the recipe has a cooked weight
  incomplete: MacroTotal['incomplete'];
}

/** Calculated fresh each time, so correcting a food corrects every recipe that uses it. */
export async function getRecipeNutrition(recipe: RecipeInput): Promise<RecipeNutrition> {
  const foods = await loadFoods(recipe);
  const { macros: batch, incomplete } = sumMacros(
    recipe.ingredients.map((item, i) => macrosForGrams(foods[i].per100g, item.grams)),
  );
  return {
    batch,
    perServing: divideMacros(batch, recipe.servings),
    per100gCooked: recipe.cookedGrams ? divideMacros(batch, recipe.cookedGrams / 100) : undefined,
    incomplete,
  };
}

export function seedRecipes(seed: SeedRecipe[]): Promise<void> {
  return seedTable(db.recipes, seed);
}

/** Works for archived recipes too, so old logs never break. */
export function getRecipe(id: string): Promise<Recipe | undefined> {
  return db.recipes.get(id);
}

export async function searchRecipes(text = ''): Promise<Recipe[]> {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const all = await db.recipes.toArray();
  return all
    .filter((r) => !r.archived && words.every((w) => r.name.toLowerCase().includes(w)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function addRecipe(input: RecipeInput): Promise<Recipe> {
  await assertValid(input);
  const recipe: Recipe = {
    ...input,
    name: input.name.trim(),
    id: crypto.randomUUID(),
    edited: true,
    archived: false,
  };
  await db.recipes.add(recipe);
  return recipe;
}

export async function updateRecipe(id: string, changes: Partial<RecipeInput>): Promise<void> {
  await db.transaction('rw', db.recipes, db.foods, async () => {
    const current = await db.recipes.get(id);
    if (!current) throw new Error(`No recipe with id "${id}"`);
    const next: Recipe = { ...current, ...changes, edited: true };
    await assertValid(next);
    await db.recipes.put(next);
  });
}

/** Hides a recipe. Old log entries may still point at it, so it is never erased. */
export async function archiveRecipe(id: string): Promise<void> {
  const changed = await db.recipes.update(id, { archived: true, edited: true });
  if (!changed && !(await db.recipes.get(id))) throw new Error(`No recipe with id "${id}"`);
}
