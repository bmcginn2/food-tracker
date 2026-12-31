// Starts the app: opens the database, then switches between the screens.
import foodSeed from './data/foods.json';
import recipeSeed from './data/recipes.json';
import { today } from './day';
import { seedFoods } from './db/foods';
import { seedRecipes } from './db/recipes';
import type { SeedFood, SeedRecipe } from './db/types';
import { $ } from './dom';
import { hideNotice } from './notice';
import { renderHome } from './home-screen';
import { onOpenDay, renderHistory } from './history-screen';
import { renderLibrary } from './library-screen';
import { renderPantry } from './pantry-screen';
import { renderSettings } from './settings-screen';
import { renderToday, setDay } from './today-screen';

const SCREENS = {
  home: renderHome, today: renderToday, history: renderHistory, pantry: renderPantry, library: renderLibrary, settings: renderSettings,
};
type Screen = keyof typeof SCREENS;
const TABS = ['home', 'today', 'history', 'pantry', 'library'] as const;

async function open(name: Screen) {
  hideNotice();
  for (const other of Object.keys(SCREENS)) {
    $(`${other}-screen`).hidden = other !== name;
  }
  for (const tab of TABS) $(`nav-${tab}`).ariaCurrent = tab === name ? 'page' : null;
  $('nav').hidden = name === 'home'; // the landing page has its own, bigger buttons
  scrollTo(0, 0);
  await SCREENS[name]();
}
function goTo(name: Screen) {
  if (name === 'today') setDay(today()); // the button always means today, even from an old day
  void open(name);
}
for (const tab of TABS) $(`nav-${tab}`).addEventListener('click', () => goTo(tab));
for (const button of document.querySelectorAll<HTMLElement>('[data-open]')) {
  button.addEventListener('click', () => goTo(button.dataset.open as Screen));
}
onOpenDay((day) => {
  setDay(day);
  void open('today');
});

try {
  await seedFoods(foodSeed as SeedFood[]); // foods first: recipes point at them
  await seedRecipes(recipeSeed as SeedRecipe[]);
  void navigator.storage?.persist?.(); // asks the browser not to clear our data when space is low
  await open('home');
  $('status').hidden = true;
} catch (error) {
  $('status').textContent = `Could not open the database: ${(error as Error).message}`;
}
