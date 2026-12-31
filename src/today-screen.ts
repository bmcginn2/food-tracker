// The daily log: progress, what you ate, and the two ways to add more.
import { addDays, dayTitle, today } from './day';
import { getGoal } from './db/goals';
import { deleteEntry, getDay } from './db/log';
import { $, el, whole } from './dom';
import { pickItem } from './food-dialogs';
import { askQuickEntry, logPicked } from './log-dialogs';
import { progressView } from './progress';

let day = today();
let currentDay = day; // what "today" was when last checked

let latest = 0;
export async function renderToday() {
  const run = ++latest;
  const [log, goal] = await Promise.all([getDay(day), getGoal(day)]);
  if (run !== latest) return;

  $('day-title').textContent = dayTitle(day);
  $<HTMLButtonElement>('day-next').disabled = day >= today();

  $('today-progress').replaceChildren(
    progressView(log.macros, goal, log.incomplete, { under: 'left', over: 'over' }),
  );

  $('entries').replaceChildren(...log.entries.map((entry) =>
    el('li', { className: 'entry' },
      el('div', {},
        el('strong', { textContent: entry.name }),
        el('span', { textContent: `${entry.amount}, ${whole(entry.macros.calories)} kcal, ${whole(entry.macros.protein)} g protein` })),
      el('button', {
        type: 'button', textContent: 'Remove', ariaLabel: `Remove ${entry.name}`,
        onclick: async () => {
          await deleteEntry(entry.id);
          await renderToday();
        },
      }))));
  $('entries-empty').hidden = log.entries.length > 0;
}

/** Chooses the day to show. Used by History before switching to this screen. */
export function setDay(next: string) {
  day = next;
}

function goTo(next: string) {
  setDay(next);
  void renderToday();
}

$('day-previous').addEventListener('click', () => goTo(addDays(day, -1)));
$('day-next').addEventListener('click', () => goTo(addDays(day, 1)));
$('log-item').addEventListener('click', async () => {
  moveOnAtFour();
  const target = day;
  const picked = await pickItem('');
  if (!picked) return;
  await logPicked(picked, target);
  await renderToday();
});
$('log-quick').addEventListener('click', async () => {
  moveOnAtFour();
  await askQuickEntry(day);
  await renderToday();
});

/** iPhones keep apps open for days. If 4am passed while showing today, show the new day. */
function moveOnAtFour() {
  const now = today();
  if (now === currentDay) return;
  if (day === currentDay) day = now;
  currentDay = now;
  void renderToday();
}
document.addEventListener('visibilitychange', moveOnAtFour);
setInterval(moveOnAtFour, 60_000);
