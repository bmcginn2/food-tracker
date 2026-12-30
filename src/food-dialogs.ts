// Two pop-ups: find a food (yours, then USDA), and enter or review one by its label.
import { addFood, searchFoods } from './db/foods';
import { per100gFromLabel } from './db/nutrition';
import { getRecipeNutrition, searchRecipes } from './db/recipes';
import {
  CATEGORIES, type Category, type Food, type FoodInput, type Macros, type Recipe,
} from './db/types';
import { searchUsda } from './db/usda';
import { $, el } from './dom';

const NUTRIENTS = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as const;

const foodDialog = $<HTMLDialogElement>('food-dialog');
const foodForm = $<HTMLFormElement>('food-form');
const pickDialog = $<HTMLDialogElement>('pick-dialog');
const pickSearch = $<HTMLInputElement>('pick-search');

foodForm.querySelector('select')!.append(...CATEGORIES.map((c) => new Option(c, c)));
$('food-cancel').addEventListener('click', () => foodDialog.close());
$('pick-cancel').addEventListener('click', () => pickDialog.close());

/** Opens the label form, optionally filled in. Resolves to the saved food, or undefined. */
export function enterFood(start: Partial<FoodInput> = {}): Promise<Food | undefined> {
  const field = (name: string) => foodForm.elements.namedItem(name) as HTMLInputElement;
  foodForm.reset();
  field('name').value = start.name ?? '';
  field('category').value = start.category ?? 'other';
  if (start.per100g) {
    field('serving').value = '100';
    for (const key of NUTRIENTS) field(key).value = String(start.per100g[key] ?? '');
  }
  $('food-message').textContent = start.usdaId
    ? 'From USDA, per 100 g. Shorten the name if you like, then save.'
    : '';
  foodDialog.showModal();

  return new Promise((resolve) => {
    let saved: Food | undefined;
    foodForm.onsubmit = async (event) => {
      event.preventDefault();
      const serving = Number(field('serving').value);
      const label = {} as Macros;
      for (const key of NUTRIENTS) {
        if (field(key).value !== '') label[key] = Number(field(key).value);
      }
      try {
        saved = await addFood({
          name: field('name').value,
          category: field('category').value as Category,
          per100g: per100gFromLabel(label, serving),
          portions: start.portions ?? [{ label: '1 serving', grams: serving }],
          ...(start.usdaId && { usdaId: start.usdaId }),
        });
        foodDialog.close();
      } catch (error) {
        $('food-message').textContent = (error as Error).message;
      }
    };
    foodDialog.onclose = () => resolve(saved);
  });
}

export type Picked = { food: Food } | { recipe: Recipe };

/** Finds a food only. Used when building recipes. */
export async function pickFood(text: string): Promise<Food | undefined> {
  const picked = await pickItem(text, false);
  return picked && 'food' in picked ? picked.food : undefined;
}

/** Opens the search pop-up. Resolves to something in your database, or undefined. */
export function pickItem(text: string, withRecipes = true): Promise<Picked | undefined> {
  return new Promise((resolve) => {
    let chosen: Picked | undefined;
    const finish = (food: Food | undefined) => {
      if (!food) return; // cancelled the form: stay here
      chosen = { food };
      pickDialog.close();
    };
    const option = (name: string, calories: number, onclick: () => void, per = '100 g') =>
      el('li', {}, el('button', { type: 'button', onclick }, name,
        el('span', { textContent: `${Math.round(calories)} kcal per ${per}` })));

    let latest = 0;
    const search = async () => {
      const run = ++latest;
      const mine = await searchFoods(pickSearch.value);
      const recipes = withRecipes ? await searchRecipes(pickSearch.value) : [];
      const nutrition = await Promise.all(recipes.map(getRecipeNutrition));
      if (run !== latest) return;
      $('pick-recipes').replaceChildren(
        ...recipes.map((recipe, i) =>
          option(recipe.name, nutrition[i].perServing.calories, () => {
            chosen = { recipe };
            pickDialog.close();
          }, 'serving'),
        ),
      );
      $('pick-recipes-section').hidden = recipes.length === 0;
      $('pick-mine').replaceChildren(
        ...mine.slice(0, 20).map((f) => option(f.name, f.per100g.calories, () => finish(f))),
      );
      $('pick-mine-empty').hidden = mine.length > 0;
      try {
        const usda = await searchUsda(pickSearch.value);
        if (run !== latest) return;
        const all = await searchFoods();
        $('pick-usda').replaceChildren(
          ...usda.map((f) =>
            option(f.name, f.per100g.calories, async () => {
              const existing = all.find((mineFood) => mineFood.usdaId === f.usdaId);
              finish(existing ?? (await enterFood(f)));
            }),
          ),
        );
        $('pick-usda-message').textContent = usda.length
          ? ''
          : pickSearch.value.trim() ? 'No matches. Try fewer words.' : 'Type to search.';
      } catch {
        if (run === latest) $('pick-usda-message').textContent = 'Could not load the USDA data. Check your connection.';
      }
    };

    pickSearch.value = text;
    pickSearch.oninput = search;
    $('pick-manual').onclick = async () => finish(await enterFood({ name: pickSearch.value.trim() }));
    pickDialog.onclose = () => {
      latest++;
      resolve(chosen);
    };
    pickDialog.showModal();
    pickDialog.scrollTop = 0;
    void search();
  });
}
