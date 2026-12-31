// Pure arithmetic: no database, no screen. Recipes and the daily log reuse this.
import type { Macros, OptionalNutrient } from './types';

const REQUIRED = ['calories', 'protein', 'carbs', 'fat'] as const;
const OPTIONAL = ['fiber', 'sugar', 'sodium'] as const;

export function scaleMacros(m: Macros, factor: number): Macros {
  const out: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const key of REQUIRED) out[key] = m[key] * factor;
  for (const key of OPTIONAL) {
    const value = m[key];
    if (value !== undefined) out[key] = value * factor; // unknown stays unknown
  }
  return out;
}

function assertGrams(grams: number): void {
  if (!Number.isFinite(grams) || grams <= 0) throw new Error('Grams must be more than 0');
}

/** Nutrition in a given weight of food. Not rounded: round only for display. */
export function macrosForGrams(per100g: Macros, grams: number): Macros {
  assertGrams(grams);
  return scaleMacros(per100g, grams / 100);
}

/** Package labels are per serving. This converts one to per 100 g. */
export function per100gFromLabel(label: Macros, servingGrams: number): Macros {
  assertGrams(servingGrams);
  return scaleMacros(label, 100 / servingGrams);
}

export interface MacroTotal {
  macros: Macros;
  /** Nutrients some ingredient had no value for, so the real total is a bit higher. */
  incomplete: OptionalNutrient[];
}

/** The nutrients an item has no value for. */
export function missingNutrients(m: Macros): OptionalNutrient[] {
  return OPTIONAL.filter((key) => m[key] === undefined);
}

/** Adds up several foods. */
export function sumMacros(items: Macros[]): MacroTotal {
  const macros: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const key of REQUIRED) macros[key] = items.reduce((sum, m) => sum + m[key], 0);
  for (const key of OPTIONAL) {
    if (items.some((m) => m[key] !== undefined)) {
      macros[key] = items.reduce((sum, m) => sum + (m[key] ?? 0), 0);
    }
  }
  const incomplete = OPTIONAL.filter((key) => items.some((m) => m[key] === undefined));
  return { macros, incomplete };
}

/** Splits a batch evenly into servings. */
export function divideMacros(m: Macros, servings: number): Macros {
  if (!Number.isFinite(servings) || servings <= 0) throw new Error('Servings must be more than 0');
  return scaleMacros(m, 1 / servings);
}
