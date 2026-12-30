// Two pop-ups: how much of a food or recipe, and a quick manual entry.
import { logFood, logManual, logRecipe } from './db/log';
import { macrosForGrams, scaleMacros } from './db/nutrition';
import { getRecipeNutrition } from './db/recipes';
import type { Macros } from './db/types';
import { $, show } from './dom';
import type { Picked } from './food-dialogs';
import { rowGrams } from './recipe-draft';
import { GRAMS_PER } from './text';

const amountDialog = $<HTMLDialogElement>('amount-dialog');
const quantity = $<HTMLInputElement>('amount-quantity');
const unit = $<HTMLSelectElement>('amount-unit');
const quickDialog = $<HTMLDialogElement>('quick-dialog');
const quickForm = $<HTMLFormElement>('quick-form');

$('amount-cancel').addEventListener('click', () => amountDialog.close());
$('quick-cancel').addEventListener('click', () => quickDialog.close());

/** Asks how much, then logs it. Resolves when the pop-up closes. */
export async function askAmount(picked: Picked, day: string): Promise<void> {
  const perServing = 'recipe' in picked ? (await getRecipeNutrition(picked.recipe)).perServing : undefined;
  $('amount-title').textContent = 'recipe' in picked ? picked.recipe.name : picked.food.name;
  $('amount-message').textContent = '';

  if ('recipe' in picked) {
    unit.replaceChildren(new Option('servings', 'serving'));
    quantity.value = '1';
  } else {
    unit.replaceChildren(
      ...picked.food.portions.map((p) => new Option(`× ${p.label} (${p.grams} g)`, p.label)),
      ...Object.keys(GRAMS_PER).map((u) => new Option(u, u)),
    );
    quantity.value = picked.food.portions.length ? '1' : '100';
  }

  const gramsNow = () =>
    'food' in picked
      ? rowGrams({ text: '', quantity: quantity.value, unit: unit.value, food: picked.food })
      : undefined;
  const preview = () => {
    let m: Macros | undefined;
    if ('food' in picked) {
      const grams = gramsNow();
      m = grams ? macrosForGrams(picked.food.per100g, grams) : undefined;
    } else if (Number(quantity.value) > 0) {
      m = scaleMacros(perServing!, Number(quantity.value));
    }
    $('amount-preview').textContent = m
      ? `${Math.round(m.calories)} kcal, protein ${show(m.protein, 'g')}, carbs ${show(m.carbs, 'g')}, fat ${show(m.fat, 'g')}`
      : 'Enter an amount.';
  };
  quantity.oninput = unit.onchange = preview;
  preview();

  $<HTMLFormElement>('amount-form').onsubmit = async (event) => {
    event.preventDefault();
    try {
      if ('recipe' in picked) {
        await logRecipe(picked.recipe, Number(quantity.value), day);
      } else {
        const amount = unit.value in GRAMS_PER
          ? `${Number(quantity.value)} ${unit.value}`
          : `${Number(quantity.value)} × ${unit.value}`;
        await logFood(picked.food, gramsNow() ?? 0, amount, day);
      }
      amountDialog.close();
    } catch (error) {
      $('amount-message').textContent = (error as Error).message;
    }
  };
  amountDialog.showModal();
  quantity.select();
  return new Promise((resolve) => { amountDialog.onclose = () => resolve(); });
}

/** For things not worth keeping in the database. */
export function askQuickEntry(day: string): Promise<void> {
  const field = (name: string) => quickForm.elements.namedItem(name) as HTMLInputElement;
  quickForm.reset();
  $('quick-message').textContent = '';
  quickForm.onsubmit = async (event) => {
    event.preventDefault();
    // Calories are required. Protein, carbs and fat left blank count as 0.
    const macros: Macros = { calories: Number(field('calories').value), protein: 0, carbs: 0, fat: 0 };
    for (const key of ['protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as const) {
      if (field(key).value !== '') macros[key] = Number(field(key).value);
    }
    try {
      await logManual(field('name').value, macros, day);
      quickDialog.close();
    } catch (error) {
      $('quick-message').textContent = (error as Error).message;
    }
  };
  quickDialog.showModal();
  return new Promise((resolve) => { quickDialog.onclose = () => resolve(); });
}
