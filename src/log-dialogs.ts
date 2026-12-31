// Two pop-ups: how much of something, and a quick manual entry.
import { getFood } from './db/foods';
import { logFood, logManual, logRecipe } from './db/log';
import { macrosForGrams, scaleMacros } from './db/nutrition';
import { pantryAmounts } from './db/pantry';
import { getRecipeNutrition } from './db/recipes';
import type { Food, Macros } from './db/types';
import { $, show, weight } from './dom';
import type { Picked } from './food-dialogs';
import { rowGrams } from './recipe-draft';
import { GRAMS_PER } from './text';

const amountDialog = $<HTMLDialogElement>('amount-dialog');
const quantity = $<HTMLInputElement>('amount-quantity');
const unit = $<HTMLSelectElement>('amount-unit');
const fromPantry = $<HTMLInputElement>('amount-from-pantry');
const quickDialog = $<HTMLDialogElement>('quick-dialog');
const quickForm = $<HTMLFormElement>('quick-form');

$('amount-cancel').addEventListener('click', () => amountDialog.close());
$('quick-cancel').addEventListener('click', () => quickDialog.close());

interface AmountQuestion {
  title: string;
  food?: Food; // measured in portions or weight. Without one, it is servings
  start?: number;
  button: string;
  /** Runs on every change, to update the text in the pop-up. */
  preview?: (amount: number | undefined) => void;
  /** Gets grams (or servings), and the wording to show. May throw to show a problem. */
  save: (amount: number, wording: string) => Promise<void>;
}

/** The "how much?" pop-up. Resolves when it closes. */
function askAmount({ title, food, start, button, preview, save }: AmountQuestion): Promise<void> {
  $('amount-title').textContent = title;
  $('amount-save').textContent = button;
  for (const id of ['amount-message', 'amount-preview', 'amount-note']) $(id).textContent = '';
  $('amount-pantry').hidden = true;

  unit.replaceChildren(...(food
    ? [
        ...food.portions.map((p) => new Option(`× ${p.label} (${p.grams} g)`, p.label)),
        ...Object.keys(GRAMS_PER).map((u) => new Option(u, u)),
      ]
    : [new Option('servings', 'serving')]));
  quantity.value = String(start ?? (food && !food.portions.length ? 100 : 1));

  const amountNow = () => {
    if (food) return rowGrams({ text: '', quantity: quantity.value, unit: unit.value, food });
    return Number(quantity.value) > 0 ? Number(quantity.value) : undefined;
  };
  const refresh = () => preview?.(amountNow());
  quantity.oninput = unit.onchange = fromPantry.onchange = refresh;
  refresh();

  $<HTMLFormElement>('amount-form').onsubmit = async (event) => {
    event.preventDefault();
    try {
      const amount = amountNow();
      if (!amount) throw new Error('Enter an amount.');
      const number = Number(quantity.value);
      await save(amount, unit.value in GRAMS_PER ? `${number} ${unit.value}` : `${number} × ${unit.value}`);
      amountDialog.close();
    } catch (error) {
      $('amount-message').textContent = (error as Error).message;
    }
  };
  amountDialog.showModal();
  quantity.select();
  return new Promise((resolve) => { amountDialog.onclose = () => resolve(); });
}

const macroText = (m: Macros) =>
  `${Math.round(m.calories)} kcal, protein ${show(m.protein, 'g')}, carbs ${show(m.carbs, 'g')}, fat ${show(m.fat, 'g')}`;

/** Asks how much you ate, then logs it. */
export async function logPicked(picked: Picked, day: string): Promise<void> {
  if ('recipe' in picked) {
    const { recipe } = picked;
    const { perServing } = await getRecipeNutrition(recipe);
    return askAmount({
      title: recipe.name,
      button: 'Log it',
      preview: (servings) => {
        $('amount-preview').textContent = servings ? macroText(scaleMacros(perServing, servings)) : 'Enter an amount.';
        $('amount-note').textContent = 'This doesn\'t change your pantry. Tap "I cooked this" on the recipe when you make a batch.';
      },
      save: async (servings) => { await logRecipe(recipe, servings, day); },
    });
  }

  const { food } = picked;
  // What one gram eaten takes from the pantry. Cooked foods come out as their raw version.
  const stored = food.buyAs ? await getFood(food.buyAs.foodId) : food;
  const ratio = food.buyAs?.ratio ?? 1;
  const have = (await pantryAmounts()).get(stored!.id) ?? 0;
  fromPantry.checked = have > 0;
  return askAmount({
    title: food.name,
    food,
    button: 'Log it',
    preview: (grams) => {
      $('amount-preview').textContent = grams ? macroText(macrosForGrams(food.per100g, grams)) : 'Enter an amount.';
      $('amount-pantry').hidden = have === 0;
      const uses = (grams ?? 0) * ratio;
      $('amount-note').textContent =
        have === 0 ? 'Not in your pantry, so nothing will be taken from it.'
        : !fromPantry.checked ? 'Your pantry won\'t change.'
        : `${stored!.name}: uses ${weight(Math.min(uses, have))} of ${weight(have)}.${uses > have ? ' That\'s all you have.' : ''}`;
    },
    save: async (grams, wording) => {
      await logFood(food, grams, wording, day, have > 0 && fromPantry.checked);
    },
  });
}

/** Asks for an amount of a food, for the pantry or grocery list. */
export function askGrams(food: Food, button: string, save: (grams: number) => Promise<void>): Promise<void> {
  return askAmount({
    title: food.name,
    food,
    button,
    preview: (grams) => {
      $('amount-preview').textContent = grams ? weight(grams) : 'Enter an amount.';
      $('amount-note').textContent = food.buyAs ? 'This is saved as its uncooked version, at its uncooked weight.' : '';
    },
    save,
  });
}

/** Asks how many servings of a recipe. */
export function askServings(title: string, start: number, button: string, save: (servings: number) => Promise<void>) {
  return askAmount({ title, start, button, save });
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
