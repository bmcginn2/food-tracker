// The add/edit recipe screen.
import { getFood } from './db/foods';
import { addRecipe, getRecipeNutrition, updateRecipe, validateRecipe } from './db/recipes';
import type { Recipe, RecipeInput } from './db/types';
import { $, el, show } from './dom';
import { pickFood } from './food-dialogs';
import {
  chooseFood, draftFromText, rowGrams, rowProblem, suggestFoods, toIngredients, type DraftRow,
} from './recipe-draft';
import { GRAMS_PER } from './text';

const form = $<HTMLFormElement>('recipe-form');
const paste = $<HTMLTextAreaElement>('recipe-paste');
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;

let rows: DraftRow[] = [];
let editingId: string | undefined;
let done: () => void = () => {};

function readForm(): RecipeInput {
  const optional = (name: string) => field(name).value.trim() || undefined;
  return {
    name: field('name').value,
    servings: Number(field('servings').value),
    ingredients: toIngredients(rows),
    cookedGrams: optional('cookedGrams') ? Number(field('cookedGrams').value) : undefined,
    seasonings: optional('seasonings'),
    storage: optional('storage'),
    steps: field('steps').value.split('\n').map((s) => s.trim()).filter(Boolean),
  };
}

let latestTotal = 0;
async function renderTotal() {
  const run = ++latestTotal;
  const recipe = readForm();
  const unfinished = rows.filter(rowProblem).length;
  let text = 'Add ingredients to see the nutrition.';
  if (recipe.ingredients.length && recipe.servings > 0) {
    const { perServing: m } = await getRecipeNutrition({ ...recipe, cookedGrams: undefined });
    text =
      `Per serving: ${Math.round(m.calories)} kcal, protein ${show(m.protein, 'g')}, ` +
      `carbs ${show(m.carbs, 'g')}, fat ${show(m.fat, 'g')}`;
  }
  if (run !== latestTotal) return;
  if (unfinished) text += ` (${unfinished} ingredient${unfinished > 1 ? 's' : ''} still to fix)`;
  $('recipe-total').textContent = text;
}

/** Draws one ingredient. Picking a food or removing the row redraws the list. */
async function rowElement(row: DraftRow, index: number): Promise<HTMLElement> {
  const status = el('span', { className: 'status' });
  const refresh = () => {
    const problem = rowProblem(row);
    const grams = rowGrams(row);
    status.textContent = problem ?? `${grams} g`;
    status.classList.toggle('problem', !!problem);
    void renderTotal();
  };
  const choose = (food: DraftRow['food']) => {
    if (!food) return;
    rows[index] = chooseFood(row, food);
    void renderRows();
  };
  const find = el('button', {
    type: 'button',
    textContent: row.food ? 'Change' : 'Find or add food',
    onclick: async () => choose(await pickFood(row.food?.name ?? row.text)),
  });
  const remove = el('button', {
    type: 'button',
    textContent: 'Remove',
    onclick: () => {
      rows.splice(index, 1);
      void renderRows();
    },
  });

  const title = row.food?.name ?? row.text;
  const quantity = el('input', {
    type: 'number', step: 'any', min: '0', inputMode: 'decimal', value: row.quantity,
    ariaLabel: `Amount of ${title}`,
    oninput: () => { row.quantity = quantity.value; refresh(); },
  });
  const unit = el('select', {
    ariaLabel: `Unit for ${title}`,
    onchange: () => { row.unit = unit.value; refresh(); },
  });
  unit.append(
    new Option('unit?', ''),
    ...Object.keys(GRAMS_PER).map((u) => new Option(u, u)),
    ...(row.food?.portions ?? []).map((p) => new Option(`× ${p.label} (${p.grams} g)`, p.label)),
  );
  unit.value = row.unit;

  const suggestions = row.food ? [] : await suggestFoods(row.text);
  refresh();
  return el('li', {},
    el('strong', { textContent: title }),
    status,
    el('div', { className: 'chips' }, ...suggestions.map((f) =>
      el('button', { type: 'button', textContent: f.name, onclick: () => choose(f) }))),
    el('div', { className: 'amount' }, quantity, unit),
    el('div', { className: 'chips' }, find, remove),
  );
}

let latestRows = 0;
async function renderRows() {
  const run = ++latestRows;
  const items = await Promise.all(rows.map(rowElement));
  if (run !== latestRows) return;
  $('recipe-rows').replaceChildren(...items);
  await renderTotal();
}

function close() {
  $('recipe-screen').hidden = true;
  $('library-screen').hidden = false;
  $('nav').hidden = false;
  scrollTo(0, 0);
  done();
}

/** Opens the screen, empty for a new recipe or filled in to edit one. */
export async function openRecipeForm(onDone: () => void, recipe?: Recipe) {
  done = onDone;
  editingId = recipe?.id;
  form.reset();
  paste.value = '';
  rows = [];
  if (recipe) {
    for (const key of ['name', 'servings', 'cookedGrams', 'seasonings', 'storage'] as const) {
      field(key).value = String(recipe[key] ?? '');
    }
    field('steps').value = recipe.steps.join('\n');
    rows = await Promise.all(recipe.ingredients.map(async (item): Promise<DraftRow> => {
      const food = await getFood(item.foodId);
      return { text: food?.name ?? item.foodId, quantity: String(item.grams), unit: 'g', food };
    }));
  }
  $('recipe-title').textContent = recipe ? 'Edit recipe' : 'Add a recipe';
  $('recipe-message').textContent = '';
  $('library-screen').hidden = true;
  $('nav').hidden = true; // so a stray tap can't lose the draft
  $('recipe-screen').hidden = false;
  scrollTo(0, 0);
  await renderRows();
}

$('recipe-read').addEventListener('click', async () => {
  rows.push(...(await draftFromText(paste.value)));
  paste.value = '';
  await renderRows();
});
$('recipe-add-row').addEventListener('click', async () => {
  const food = await pickFood('');
  if (!food) return;
  rows.push({ text: food.name, quantity: '', unit: 'g', food });
  await renderRows();
});
$('recipe-cancel').addEventListener('click', close);
field('servings').addEventListener('input', renderTotal);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const recipe = readForm();
  // Unfinished rows block saving, so an ingredient is never dropped silently.
  const problems = [
    ...(paste.value.trim() ? ['Tap "Read ingredients" to use the text in the box, or clear it'] : []),
    ...rows.flatMap((r) => (rowProblem(r) ? [`${r.food?.name ?? r.text}: ${rowProblem(r)}`] : [])),
    ...(rows.length && !recipe.ingredients.length ? [] : validateRecipe(recipe)),
  ];
  if (problems.length) {
    $('recipe-message').textContent = problems.join('\n');
    return;
  }
  try {
    if (editingId) await updateRecipe(editingId, recipe);
    else await addRecipe(recipe);
    close();
  } catch (error) {
    $('recipe-message').textContent = (error as Error).message;
  }
});
