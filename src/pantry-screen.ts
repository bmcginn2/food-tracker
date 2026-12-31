// The Pantry page: grocery list on top, what you have below. Also "I cooked this".
import { getFood } from './db/foods';
import {
  addRecipesToList, addToList, buyList, discardList, getList, setListAmount, type PlannedRecipe,
} from './db/grocery';
import { addToPantry, cookRecipe, pantryAmounts, putBack, setPantry } from './db/pantry';
import { searchRecipes } from './db/recipes';
import type { Food, PantryItem, Recipe } from './db/types';
import { $, el, pounds } from './dom';
import { pickFood } from './food-dialogs';
import { askGrams, askServings } from './log-dialogs';
import { showNotice } from './notice';

const planDialog = $<HTMLDialogElement>('plan-dialog');

/** "about 2 × 1 medium", for foods you buy by the piece. */
function pieces(food: Food, grams: number): string {
  const piece = food.portions.find((p) => /^1 (medium|large|clove)$/.test(p.label));
  if (!piece || grams < piece.grams / 2) return '';
  return `, about ${Math.ceil(grams / piece.grams - 0.1)} ${piece.label.slice(2)}`;
}

async function withFoods<T extends { foodId: string }>(items: T[]) {
  const rows = await Promise.all(items.map(async (item) => ({ item, food: await getFood(item.foodId) })));
  return rows
    .filter((r): r is { item: T; food: Food } => r.food !== undefined)
    .sort((a, b) => a.food.category.localeCompare(b.food.category) || a.food.name.localeCompare(b.food.name));
}

/** A food with an amount you can edit. Saves when you leave the box. */
function stockRow(food: Food, grams: number, note: string, save: (grams: number) => Promise<void>) {
  const input = el('input', {
    type: 'number', min: '0', step: 'any', inputMode: 'decimal', value: String(grams),
    ariaLabel: `Grams of ${food.name}`,
    onchange: async () => {
      const typed = Number(input.value);
      // A cleared box puts the old amount back. Removing is what the × is for.
      if (input.value !== '' && Number.isFinite(typed) && typed >= 0) await save(typed);
      await renderPantry();
    },
  });
  return el('li', { className: 'stock' },
    el('div', {}, el('strong', { textContent: food.name }), el('span', { textContent: note })),
    el('label', {}, input, 'g'),
    el('button', {
      type: 'button', className: 'remove', textContent: '×', ariaLabel: `Remove ${food.name}`,
      onclick: async () => { await save(0); await renderPantry(); },
    }));
}

let latest = 0;
export async function renderPantry() {
  const run = ++latest;
  const have = await pantryAmounts();
  const stock = await withFoods<PantryItem>([...have].map(([foodId, grams]) => ({ foodId, grams })));
  const list = await withFoods(await getList());
  if (run !== latest) return;

  const buying = list.filter((r) => r.item.grams > 0);
  const skipped = list.filter((r) => r.item.grams === 0);
  $('grocery').hidden = list.length === 0;
  $('grocery-empty').hidden = list.length > 0;
  $<HTMLButtonElement>('grocery-bought').disabled = buying.length === 0;

  $('grocery-items').replaceChildren(...(buying.length
    ? buying.map(({ item, food }) => {
        const owned = have.get(item.foodId) ?? 0;
        // Only worth saying when it isn't simply the amount in the box.
        const reason = item.needed && item.needed !== item.grams ? `. Recipes need ${item.needed} g${owned ? `, you have ${owned} g` : ''}` : '';
        return stockRow(food, item.grams, `${pounds(item.grams)}${pieces(food, item.grams)}${reason}`,
          (grams) => setListAmount(item.foodId, grams));
      })
    : [el('li', { textContent: 'Nothing to buy. You have it all.' })]));

  $('grocery-skipped').hidden = skipped.length === 0;
  $('grocery-skipped-items').replaceChildren(...skipped.map(({ item, food }) =>
    el('li', { className: 'entry' },
      el('div', {},
        el('strong', { textContent: food.name }),
        el('span', { textContent: `Recipes need ${item.needed} g, you have ${have.get(item.foodId) ?? 0} g` })),
      el('button', {
        type: 'button', textContent: 'Buy it', ariaLabel: `Buy ${food.name}`,
        onclick: async () => { await setListAmount(item.foodId, item.needed); await renderPantry(); },
      }))));

  $('pantry-empty').hidden = stock.length > 0;
  $('pantry-items').replaceChildren(...stock.map(({ item, food }) =>
    stockRow(food, item.grams, pounds(item.grams) + pieces(food, item.grams), (grams) => setPantry(item.foodId, grams))));
}

/** The + button: choose recipes and batches. */
async function openPlan() {
  const recipes = await searchRecipes();
  const batches = new Map<string, number>();
  $('plan-message').textContent = recipes.length ? '' : 'Add a recipe in the Library first.';
  $('plan-recipes').replaceChildren(...recipes.map((recipe) => {
    const count = el('output', { textContent: '0' });
    const change = (by: number) => {
      const next = Math.max(0, (batches.get(recipe.id) ?? 0) + by);
      batches.set(recipe.id, next);
      count.textContent = String(next);
    };
    return el('li', { className: 'stepper' },
      el('div', {}, el('strong', { textContent: recipe.name }), el('span', { textContent: `${recipe.servings} servings a batch` })),
      el('button', { type: 'button', textContent: '−', ariaLabel: `Fewer ${recipe.name}`, onclick: () => change(-1) }),
      count,
      el('button', { type: 'button', textContent: '+', ariaLabel: `More ${recipe.name}`, onclick: () => change(1) }));
  }));
  $('plan-save').onclick = async () => {
    const plan: PlannedRecipe[] = recipes
      .map((recipe) => ({ recipe, batches: batches.get(recipe.id) ?? 0 }))
      .filter((p) => p.batches > 0);
    try {
      await addRecipesToList(plan);
      planDialog.close();
      await renderPantry();
    } catch (error) {
      $('plan-message').textContent = (error as Error).message;
    }
  };
  planDialog.showModal();
  planDialog.scrollTop = 0;
}

/** Takes a batch's ingredients out of the pantry, and says what was missing. */
export function askCooked(recipe: Recipe): Promise<void> {
  return askServings(`How many servings of ${recipe.name} did you make?`, recipe.servings, 'I cooked this', async (servings) => {
    const { taken, short } = await cookRecipe(recipe, servings);
    const missing = (await withFoods(short)).map(({ item, food }) => `${food.name}: ${item.grams} g short`);
    showNotice(
      [
        taken.length ? `Took ${taken.length} ingredient${taken.length === 1 ? '' : 's'} out of your pantry.` : 'None of these ingredients were in your pantry.',
        ...(taken.length ? missing : []),
      ].join('\n'),
      taken.length ? () => putBack(taken) : undefined,
    );
  });
}

$('plan-open').addEventListener('click', openPlan);
$('plan-cancel').addEventListener('click', () => planDialog.close());
$('grocery-add').addEventListener('click', async () => {
  const food = await pickFood('');
  if (food) await askGrams(food, 'Add to list', (grams) => addToList(food, grams));
  await renderPantry();
});
$('pantry-add').addEventListener('click', async () => {
  const food = await pickFood('');
  if (food) await askGrams(food, 'Add to pantry', (grams) => addToPantry(food, grams));
  await renderPantry();
});
$('grocery-discard').addEventListener('click', async () => {
  if (!confirm('Discard this grocery list? Your pantry won\'t change.')) return;
  await discardList();
  await renderPantry();
});
$('grocery-bought').addEventListener('click', async () => {
  if (!confirm('Add everything on this list to your pantry and clear the list?')) return;
  const count = await buyList();
  await renderPantry();
  showNotice(`Added ${count} item${count === 1 ? '' : 's'} to your pantry.`);
});
