// The daily log: progress, what you ate, and the two ways to add more.
import { addDays, dayTitle, today } from './day';
import { getGoal } from './db/goals';
import { deleteEntry, getDay } from './db/log';
import { $, el } from './dom';
import { pickItem } from './food-dialogs';
import { askAmount, askQuickEntry } from './log-dialogs';

const RING_LENGTH = 2 * Math.PI * 52; // circumference of the circle in index.html
const BARS = [
  ['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat'], ['fiber', 'Fiber'], ['sugar', 'Sugar'],
] as const;
const whole = (n: number) => Math.round(n).toLocaleString();

let day = today();
let currentDay = day; // what "today" was when last checked

let latest = 0;
export async function renderToday() {
  const run = ++latest;
  const [log, goal] = await Promise.all([getDay(day), getGoal(day)]);
  if (run !== latest) return;

  $('day-title').textContent = dayTitle(day);
  $<HTMLButtonElement>('day-next').disabled = day >= today();

  const eaten = Math.round(log.macros.calories);
  const left = goal.calories - eaten;
  $('ring-fill').style.strokeDasharray =
    `${Math.min(eaten / goal.calories, 1) * RING_LENGTH} ${RING_LENGTH}`;
  $('ring-eaten').textContent = whole(eaten);
  $('ring-goal').textContent = `of ${whole(goal.calories)} kcal`;
  $('ring-left').textContent =
    left > 0 ? `${whole(left)} kcal left` : left < 0 ? `${whole(-left)} kcal over` : 'Right on goal';

  $('bars').replaceChildren(...BARS.map(([key, label]) => {
    const amount = log.macros[key] ?? 0;
    const unsure = (key === 'fiber' || key === 'sugar') && log.incomplete.includes(key);
    const overLimit = key === 'sugar' && amount > goal.sugar;
    const fill = el('div', { className: overLimit ? 'fill over' : 'fill' });
    fill.style.width = `${Math.min(amount / goal[key], 1) * 100}%`;
    const target = key === 'sugar' ? `limit ${whole(goal[key])} g` : `${whole(goal[key])} g`;
    return el('li', {},
      el('div', { className: 'bar-label' },
        el('strong', { textContent: label }),
        el('span', {
          textContent: `${unsure ? 'at least ' : ''}${whole(amount)} / ${target}${overLimit ? ', over limit' : ''}`,
        })),
      el('div', { className: 'track' }, fill));
  }));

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

function goTo(next: string) {
  day = next;
  void renderToday();
}

$('day-previous').addEventListener('click', () => goTo(addDays(day, -1)));
$('day-next').addEventListener('click', () => goTo(addDays(day, 1)));
$('log-item').addEventListener('click', async () => {
  moveOnAtFour();
  const target = day;
  const picked = await pickItem('');
  if (!picked) return;
  await askAmount(picked, target);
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
