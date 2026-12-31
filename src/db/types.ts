// The shape of the data. No logic lives here.

/** Nutrition numbers. Used for foods now, and for recipes and log entries later. */
export interface Macros {
  calories: number; // kcal
  protein: number; // grams, like everything below except sodium
  carbs: number; // total carbs, INCLUDING fiber (same as a US nutrition label)
  fat: number;
  fiber?: number; // optional: a missing value means "unknown", which is not the same as 0
  sugar?: number;
  sodium?: number; // milligrams
}

export const CATEGORIES = [
  'meat', 'seafood', 'dairy', 'grains', 'beans', 'vegetables',
  'fruit', 'nuts', 'pantry', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** A shortcut so you can log "1 large egg" instead of weighing 50 g. */
export interface Portion {
  label: string;
  grams: number;
}

/** What you supply when creating a food. */
export interface FoodInput {
  name: string;
  category: Category;
  per100g: Macros;
  portions: Portion[];
  brand?: string;
  usdaId?: string; // which USDA record the numbers came from
  /** For cooked foods: what you buy and keep instead. 100 g cooked rice = 36 g dry, ratio 0.36. */
  buyAs?: { foodId: string; ratio: number };
}

/** What is stored in the database. */
export interface Food extends FoodInput {
  id: string; // 'egg-raw' for starter foods, a random UUID for ones you add
  edited: boolean; // true once changed in the app, so foods.json stops overwriting it
  archived: boolean; // "deleted" foods are hidden, never removed
}

/** One entry in src/data/foods.json. */
export type SeedFood = Omit<Food, 'edited' | 'archived'>;

/** One line of a recipe. Points at a food by id, so the food's numbers live in one place. */
export interface Ingredient {
  foodId: string;
  grams: number; // for the WHOLE batch, not per serving
}

/** What you supply when creating a recipe. */
export interface RecipeInput {
  name: string;
  servings: number;
  ingredients: Ingredient[];
  cookedGrams?: number; // optional: weight of the finished batch, if you weigh it
  seasonings?: string; // a note only, not counted in the nutrition
  storage?: string;
  steps: string[];
}

/** What is stored. Nutrition is deliberately absent: it is calculated when needed. */
export interface Recipe extends RecipeInput {
  id: string;
  edited: boolean;
  archived: boolean;
}

/** One entry in src/data/recipes.json. */
export type SeedRecipe = Omit<Recipe, 'edited' | 'archived'>;

export type OptionalNutrient = 'fiber' | 'sugar' | 'sodium';

/** One thing you ate. */
export interface LogEntry {
  id: string;
  day: string; // '2026-12-30'. Decided once, by the 4am rule, then never recalculated
  loggedAt: number; // the moment you saved it, in milliseconds
  type: 'food' | 'recipe' | 'manual';
  sourceId?: string; // the food or recipe id. Manual entries have none
  name: string; // copied, like the macros, so later edits can't rewrite history
  amount: string; // for display: '2 × 1 large', '150 g', '1 serving'
  macros: Macros;
  incomplete: OptionalNutrient[]; // nutrients whose true total may be higher
  fromPantry?: PantryItem; // what this took out, so removing the entry can put it back
}

/** Something you have at home. */
export interface PantryItem {
  foodId: string;
  grams: number;
}

/** One line of the current grocery list. */
export interface GroceryItem {
  foodId: string;
  grams: number; // how much to buy. Yours to edit. 0 = not buying
  needed: number; // what the chosen recipes call for in total
}

/** Daily targets. Each applies from its startDay until a later one replaces it. */
export interface Goal {
  startDay: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number; // a limit to stay under. The others are targets to reach
}
