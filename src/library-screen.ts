// The library: browse and add recipes and foods.
import { getFood, searchFoods } from './db/foods';
import { macrosForGrams } from './db/nutrition';
import { getRecipeNutrition, searchRecipes } from './db/recipes';
import type { Recipe } from './db/types';
import { $, el, show } from './dom';
import { enterFood } from './food-dialogs';
import { askCooked } from './pantry-screen';
import { openRecipeForm } from './recipe-form';

const search = $<HTMLInputElement>('search');
const grams = $<HTMLInputElement>('grams');

let latest = 0;
async function renderFoods() {
  const run = ++latest;
  const foods = await searchFoods(search.value);
  if (run !== latest) return; // a newer keystroke already took over

  const amount = Number(grams.value) > 0 ? Number(grams.value) : 100;
  $('food-status').textContent = `${foods.length} foods, showing nutrition for ${amount} g`;
  $('results').replaceChildren(
    ...foods.map((food) => {
      const m = macrosForGrams(food.per100g, amount);
      return el('li', {},
        el('strong', { textContent: `${food.name}: ${Math.round(m.calories)} kcal` }),
        el('span', { textContent: `Protein ${show(m.protein, 'g')}, carbs ${show(m.carbs, 'g')}, fat ${show(m.fat, 'g')}` }),
        el('span', { textContent: `Fiber ${show(m.fiber, 'g')}, sugar ${show(m.sugar, 'g')}, sodium ${show(m.sodium, 'mg')}` }),
        el('span', { textContent: food.portions.map((p) => `${p.label} = ${p.grams} g`).join('; ') }),
      );
    }),
  );
}

async function recipeCard(recipe: Recipe): Promise<HTMLElement> {
  const { perServing: m, incomplete } = await getRecipeNutrition(recipe);
  const atLeast = (key: 'fiber' | 'sugar') => (incomplete.includes(key) ? 'at least ' : '');
  const foods = await Promise.all(recipe.ingredients.map((i) => getFood(i.foodId)));

  return el('details', {},
    el('summary', {}, `${recipe.name}: ${Math.round(m.calories)} kcal`,
      el('span', {
        textContent:
          `Protein ${show(m.protein, 'g')}, carbs ${show(m.carbs, 'g')}, fat ${show(m.fat, 'g')}, ` +
          `fiber ${atLeast('fiber')}${show(m.fiber, 'g')}, sugar ${atLeast('sugar')}${show(m.sugar, 'g')}`,
      })),
    el('p', { textContent: `Batch of ${recipe.servings} servings` }),
    el('ul', {}, ...recipe.ingredients.map((item, i) =>
      el('li', { textContent: `${foods[i]!.name}: ${item.grams} g` }))),
    ...(recipe.seasonings ? [el('p', { textContent: `Seasonings: ${recipe.seasonings}` })] : []),
    el('ol', {}, ...recipe.steps.map((step) => el('li', { textContent: step }))),
    ...(recipe.storage ? [el('p', { textContent: `Storage: ${recipe.storage}` })] : []),
    el('button', { type: 'button', className: 'primary', textContent: 'I cooked this', onclick: () => askCooked(recipe) }),
    el('button', { type: 'button', textContent: 'Edit recipe', onclick: () => openRecipeForm(renderLibrary, recipe) }),
  );
}

export async function renderLibrary() {
  const recipes = await searchRecipes();
  $('recipes').replaceChildren(...(await Promise.all(recipes.map(recipeCard))));
  await renderFoods();
}

search.addEventListener('input', renderFoods);
grams.addEventListener('input', renderFoods);
$('add-recipe').addEventListener('click', () => openRecipeForm(renderLibrary));
$('add-food').addEventListener('click', async () => {
  if (await enterFood()) await renderFoods();
});
