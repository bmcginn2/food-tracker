import { Dexie, type Table } from 'dexie';
import type { Food, Goal, GroceryItem, LogEntry, PantryItem, Recipe } from './types';

export class FoodTrackerDB extends Dexie {
  foods!: Table<Food, string>; // <what is stored, type of its id>
  recipes!: Table<Recipe, string>;
  log!: Table<LogEntry, string>;
  goals!: Table<Goal, string>;
  pantry!: Table<PantryItem, string>;
  groceries!: Table<GroceryItem, string>;

  constructor(name = 'food-tracker') {
    super(name);

    // List only the primary key and the fields you want to look up BY, not
    // every field. Whole objects are stored either way. 'id' is the key.
    this.version(1).stores({ foods: 'id' });

    // A new table goes in a new version, leaving the line above alone. Dexie
    // upgrades an existing database in place, so nothing already saved is lost.
    this.version(2).stores({ recipes: 'id' });

    // 'id, day' = keyed by id, and also indexed by day. The log grows forever, so
    // unlike foods we want to fetch one day without reading everything.
    this.version(3).stores({ log: 'id, day', goals: 'startDay' });

    // Keyed by food, so a food can only be in each list once.
    this.version(4).stores({ pantry: 'foodId', groceries: 'foodId' });
  }
}

export const db = new FoodTrackerDB();
