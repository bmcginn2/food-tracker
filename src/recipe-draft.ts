// The logic behind the recipe form, kept apart from the screen so it can be tested.
import { searchFoods } from './db/foods';
import type { Food, Ingredient } from './db/types';
import { GRAMS_PER, parseIngredientLine, similarity, type ParsedLine, type WeightUnit } from './text';

export interface DraftRow {
  text: string; // what was typed, shown until a food is chosen
  quantity: string; // kept as text because it mirrors an input box
  unit: string; // 'g', 'oz', ... or a portion label, or '' when still to be chosen
  measure?: string;
  food?: Food;
}

/** Your foods that look like the text, closest first. */
export async function suggestFoods(text: string, limit = 4): Promise<Food[]> {
  return (await searchFoods())
    .map((food) => ({ food, score: similarity(text, food.name) }))
    .filter((s) => s.score >= 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.food);
}

/** Finds the portion a measure means, but only if there is exactly one candidate. */
function portionFor(food: Food, measure?: string): string {
  if (!measure) return '';
  const labels = food.portions.map((p) => p.label);
  if (labels.includes(`1 ${measure}`)) return `1 ${measure}`;
  const matches = labels.filter((l) => new RegExp(`^1 ${measure}\\b`).test(l));
  return matches.length === 1 ? matches[0] : '';
}

export function chooseFood(row: DraftRow, food: Food): DraftRow {
  const unit = row.unit in GRAMS_PER ? row.unit : portionFor(food, row.measure);
  return { ...row, food, unit };
}

function rowFrom(parsed: ParsedLine): DraftRow {
  return {
    text: parsed.name,
    quantity: parsed.quantity === undefined ? '' : String(+parsed.quantity.toFixed(3)),
    unit: parsed.unit ?? (parsed.quantity === undefined ? 'g' : ''),
    measure: parsed.measure,
  };
}

/** Pasted text to rows. A food is picked for you only when its name has the same words. */
export async function draftFromText(text: string): Promise<DraftRow[]> {
  const foods = await searchFoods();
  return text
    .split('\n')
    .map(parseIngredientLine)
    .filter((p): p is ParsedLine => p !== undefined)
    .map((parsed) => {
      const row = rowFrom(parsed);
      const same = foods.filter((f) => similarity(parsed.name, f.name) === 1);
      return same.length === 1 ? chooseFood(row, same[0]) : row;
    });
}

/** Weight of a row in grams, or undefined if something is still missing. */
export function rowGrams(row: DraftRow): number | undefined {
  const quantity = Number(row.quantity);
  if (!row.food || !(quantity > 0)) return undefined;
  const perUnit =
    GRAMS_PER[row.unit as WeightUnit] ?? row.food.portions.find((p) => p.label === row.unit)?.grams;
  return perUnit === undefined ? undefined : Math.round(quantity * perUnit * 10) / 10 || undefined;
}

/** What still needs fixing in a row, in words for the screen. */
export function rowProblem(row: DraftRow): string | undefined {
  if (!row.food) return 'No exact match. Pick a food below or find one.';
  if (!(Number(row.quantity) > 0)) return 'Enter an amount.';
  if (rowGrams(row) === undefined) return 'Choose a unit.';
  return undefined;
}

/** Only the finished rows, ready to store. */
export function toIngredients(rows: DraftRow[]): Ingredient[] {
  return rows.flatMap((row) => {
    const grams = rowGrams(row);
    return row.food && grams ? [{ foodId: row.food.id, grams }] : [];
  });
}
