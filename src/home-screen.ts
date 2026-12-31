// The landing page: the moon, how the day is going, and where to go next.
import { today } from './day';
import { getGoal } from './db/goals';
import { getDay } from './db/log';
import { $ } from './dom';
import { moonPhase } from './moon';
import { drawMoon } from './moon-canvas';
import { nextQuote, type Quote } from './quotes';

let quote: Quote | undefined;

function showQuote() {
  quote = nextQuote(quote);
  $('quote-text').textContent = quote.text;
  $('quote-author').textContent = `${quote.author}, ${quote.from}`;
}

async function showMoon() {
  const day = today();
  const [log, goal] = await Promise.all([getDay(day), getGoal(day)]);
  const { light, words } = moonPhase(log.macros.calories, goal.calories);
  $('moon').style.setProperty('--light', String(light));
  $('vibe-words').textContent = words;
  $('vibe').style.setProperty('--progress', String(light));
  await drawMoon($<HTMLCanvasElement>('moon-canvas'), light);
}

export async function renderHome() {
  showQuote();
  await showMoon();
}

$('quote').addEventListener('click', showQuote);
// Coming back to the app: a fresh quote, and a new moon if 4am has passed.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('home-screen').hidden) void renderHome();
});
