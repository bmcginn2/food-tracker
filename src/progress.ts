// The calorie ring and macro bars. Today shows one day; History shows an average day.
import type { GoalValues } from './db/goals';
import type { Macros, OptionalNutrient } from './db/types';
import { el, whole } from './dom';

const RING_LENGTH = 2 * Math.PI * 52; // circumference of the ring's circle
const BARS = [
  ['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat'], ['fiber', 'Fiber'], ['sugar', 'Sugar'],
] as const;

export function progressView(
  macros: Macros,
  goal: GoalValues,
  incomplete: OptionalNutrient[],
  words: { under: string; over: string },
): HTMLElement {
  const eaten = Math.round(macros.calories);
  const left = Math.round(goal.calories) - eaten;
  const filled = Math.min(eaten / goal.calories, 1) * RING_LENGTH;

  const ring = el('div', { className: 'ring' });
  // Safe as HTML: the only thing inserted is a number we just calculated.
  ring.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="52" />` +
    // Left out at zero, where its rounded end would still show as a dot.
    (filled > 0
      ? `<circle class="ring-fill" cx="60" cy="60" r="52" transform="rotate(-90 60 60)" ` +
        `stroke-dasharray="${filled} ${RING_LENGTH}" />`
      : '') + '</svg>';
  ring.append(el('div', { className: 'ring-text' },
    el('strong', { textContent: whole(eaten) }),
    el('span', { textContent: `of ${whole(goal.calories)} kcal` })));

  const bars = BARS.map(([key, label]) => {
    const amount = macros[key] ?? 0;
    const unsure = (key === 'fiber' || key === 'sugar') && incomplete.includes(key);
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
  });

  return el('div', {},
    ring,
    el('p', {
      className: 'total ring-left',
      textContent: left === 0 ? 'Right on goal' : `${whole(Math.abs(left))} kcal ${left > 0 ? words.under : words.over}`,
    }),
    el('ul', { className: 'bars' }, ...bars));
}
