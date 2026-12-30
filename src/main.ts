// Starts the app: opens the database, then switches between the three screens.
import foodSeed from './data/foods.json';
import recipeSeed from './data/recipes.json';
import { seedFoods } from './db/foods';
import { seedRecipes } from './db/recipes';
import type { SeedFood, SeedRecipe } from './db/types';
import { $ } from './dom';
import { renderLibrary } from './library-screen';
import { renderSettings } from './settings-screen';
import { renderToday } from './today-screen';

const SCREENS = { today: renderToday, library: renderLibrary, settings: renderSettings };
type Screen = keyof typeof SCREENS;

async function open(name: Screen) {
  for (const other of Object.keys(SCREENS)) {
    $(`${other}-screen`).hidden = other !== name;
    $(`nav-${other}`).ariaCurrent = other === name ? 'page' : null;
  }
  scrollTo(0, 0);
  await SCREENS[name]();
}
for (const name of Object.keys(SCREENS) as Screen[]) {
  $(`nav-${name}`).addEventListener('click', () => open(name));
}

try {
  await seedFoods(foodSeed as SeedFood[]); // foods first: recipes point at them
  await seedRecipes(recipeSeed as SeedRecipe[]);
  void navigator.storage?.persist?.(); // asks the browser not to clear our data when space is low
  await open('today');
  $('nav').hidden = false;
  $('status').hidden = true;
} catch (error) {
  $('status').textContent = `Could not open the database: ${(error as Error).message}`;
}
