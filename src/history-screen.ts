// The History page: week, month or all time.
import { addDays, dayTitle, formatDay, today } from './day';
import {
  BANDS, bucketDays, firstLoggedDay, getPeriod, monthRange, weekRange,
  type DaySummary, type PeriodSummary, type Range,
} from './db/history';
import { $, el, whole } from './dom';
import { progressView } from './progress';

type View = 'week' | 'month' | 'all';
const VIEWS: View[] = ['week', 'month', 'all'];

let view: View = 'week';
let anchor = today(); // any day inside the week or month being shown
let openDay: (day: string) => void = () => {};

/** Lets main.ts say what "Open this day" does. */
export function onOpenDay(action: (day: string) => void) {
  openDay = action;
}

function rangeFor(first: string | undefined): Range {
  if (view === 'week') return weekRange(anchor);
  if (view === 'month') return monthRange(anchor);
  return { start: first && first < today() ? first : today(), end: today() };
}

function periodTitle({ start, end }: Range): string {
  if (view === 'all') return `Since ${formatDay(start, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const now = today();
  if (view === 'month') {
    return now >= start && now <= end ? 'This month' : formatDay(start, { month: 'long', year: 'numeric' });
  }
  if (now >= start && now <= end) return 'This week';
  const short = { month: 'short', day: 'numeric' } as const;
  return `${formatDay(start, short)} – ${formatDay(end, short)}`;
}

function offGoal(calories: number, goal: number): string {
  const off = Math.round(calories) - Math.round(goal);
  return off === 0 ? 'right on goal' : `${whole(Math.abs(off))} ${off > 0 ? 'over' : 'under'}`;
}

function describeDay(d: DaySummary): string {
  if (!d.logged) return `${dayTitle(d.day)}: nothing logged`;
  const text = `${dayTitle(d.day)}: ${whole(d.macros.calories)} kcal`;
  return d.finished ? `${text}, ${offGoal(d.macros.calories, d.goal.calories)}` : `${text} so far`;
}

interface Column {
  value: number;
  goal?: number;
  color: string; // a CSS class
  axis: string; // label under the bar, or ''
  amount: string; // second label under the bar, or ''
  text: string; // shown when tapped
  day?: string;
}

/** One bar per column, with a line at each column's own goal. */
function chart(columns: Column[]): HTMLElement {
  const max = Math.max(1, ...columns.flatMap((c) => [c.value, c.goal ?? 0])) * 1.12;
  const detail = el('p', { className: 'chart-detail', textContent: 'Tap a bar for details.' });
  detail.setAttribute('role', 'status');
  const bars = columns.map((c) => {
    const plot = el('div', { className: 'plot' });
    if (c.value > 0) {
      const bar = el('div', { className: `bar ${c.color}` });
      bar.style.height = `${(c.value / max) * 100}%`;
      plot.append(bar);
    }
    if (c.goal) {
      const line = el('div', { className: 'goal-line' });
      line.style.bottom = `${(c.goal / max) * 100}%`;
      plot.append(line);
    }
    const button = el('button', { type: 'button', className: 'column', ariaLabel: c.text }, plot,
      el('span', { className: 'axis', textContent: c.axis }),
      ...(c.amount ? [el('span', { className: 'axis', textContent: c.amount })] : []));
    button.onclick = () => {
      for (const other of bars) other.classList.toggle('selected', other === button);
      detail.replaceChildren(c.text);
      if (c.day && c.day <= today()) {
        detail.append(' ', el('button', {
          type: 'button', className: 'link', textContent: 'Open this day', onclick: () => openDay(c.day!),
        }));
      }
    };
    return button;
  });
  return el('div', {},
    el('p', { className: 'legend' }, el('span', { className: 'goal-key' }), ' Calorie goal'),
    el('div', { className: columns.length > 12 ? 'chart dense' : 'chart' }, ...bars),
    detail);
}

function dayColumns(days: DaySummary[]): Column[] {
  return days.map((d) => {
    const date = Number(d.day.slice(8));
    return {
      value: d.macros.calories,
      goal: d.goal.calories,
      color: d.band ?? 'unfinished',
      axis: view === 'week' ? formatDay(d.day, { weekday: 'short' }) : date % 7 === 1 ? String(date) : '',
      amount: view === 'week' && d.logged ? whole(d.macros.calories) : '',
      text: d.day > today() ? `${dayTitle(d.day)}: not here yet` : describeDay(d),
      day: d.day,
    };
  });
}

function bucketColumns(period: PeriodSummary): { by: string; columns: Column[] } {
  const { by, buckets } = bucketDays(period.days);
  const every = Math.ceil(buckets.length / 6); // at most six labels, so they never collide
  return {
    by,
    columns: buckets.map((b, i) => {
      const name = by === 'month'
        ? formatDay(b.start, { month: 'long', year: 'numeric' })
        : `Week of ${formatDay(b.start, { month: 'short', day: 'numeric' })}`;
      return {
        value: b.calories ?? 0,
        goal: b.goal,
        color: 'average',
        axis: i % every === 0
          ? formatDay(b.start, by === 'month' ? { month: 'short' } : { month: 'numeric', day: 'numeric' })
          : '',
        amount: '',
        text: b.calories === undefined
          ? `${name}: no finished days`
          : `${name}: average ${whole(b.calories)} kcal, ${offGoal(b.calories, b.goal!)} (${b.counted} day${b.counted === 1 ? '' : 's'})`,
      };
    }),
  };
}

function bandTiles(period: PeriodSummary): HTMLElement {
  return el('ul', { className: 'tiles' }, ...BANDS.map((band) =>
    el('li', {},
      el('span', { className: `swatch ${band.id}` }),
      el('strong', { textContent: String(period.bands[band.id]) }),
      el('span', { textContent: band.label }))));
}

function dayTable(days: DaySummary[]): HTMLElement {
  const logged = days.filter((d) => d.logged).reverse();
  const row = (cell: 'th' | 'td', values: string[]) => el('tr', {}, ...values.map((v) => el(cell, { textContent: v })));
  return el('details', {},
    el('summary', { textContent: 'Every day in numbers' }),
    el('div', { className: 'table-wrap' },
      el('table', {},
        el('thead', {}, row('th', ['Day', 'Kcal', 'Vs. goal', 'Protein', 'Carbs', 'Fat'])),
        el('tbody', {}, ...logged.map((d) => row('td', [
          formatDay(d.day, { month: 'short', day: 'numeric' }),
          whole(d.macros.calories),
          d.finished ? offGoal(d.macros.calories, d.goal.calories) : 'so far',
          `${whole(d.macros.protein)} g`, `${whole(d.macros.carbs)} g`, `${whole(d.macros.fat)} g`,
        ]))))));
}

let latest = 0;
let drawnOn = ''; // the day this page was last drawn
export async function renderHistory() {
  const run = ++latest;
  drawnOn = today();
  const first = await firstLoggedDay();
  const range = rangeFor(first);
  const period = await getPeriod(range.start, range.end);
  if (run !== latest) return;

  for (const name of VIEWS) $(`view-${name}`).ariaPressed = String(name === view);
  $('period-title').textContent = periodTitle(range);
  $('period-previous').hidden = $('period-next').hidden = view === 'all';
  $<HTMLButtonElement>('period-previous').disabled = !first || range.start <= first;
  $<HTMLButtonElement>('period-next').disabled = range.end >= today();

  if (!period.days.some((d) => d.logged)) {
    $('history-body').replaceChildren(el('p', { textContent: 'Nothing logged in this period.' }));
    return;
  }

  const { columns, by } = view === 'all'
    ? bucketColumns(period)
    : { columns: dayColumns(period.days), by: 'day' };
  const missed = period.notLogged ? ` ${period.notLogged} not logged.` : '';
  $('history-body').replaceChildren(
    el('h2', { textContent: by === 'day' ? 'Calories by day' : `Average calories by ${by}` }),
    chart(columns),
    el('h2', { textContent: 'Days near your calorie goal' }),
    bandTiles(period),
    el('p', {
      className: 'note',
      textContent: `${period.counted} finished day${period.counted === 1 ? '' : 's'} counted.${missed} Today counts once it ends at 4am.`,
    }),
    el('h2', { textContent: 'Average day' }),
    period.average
      ? progressView(period.average.macros, period.average.goal, period.average.incomplete, {
          under: 'under goal on average', over: 'over goal on average',
        })
      : el('p', { textContent: 'Shows up after your first finished day.' }),
    dayTable(period.days),
  );
}

for (const name of VIEWS) {
  $(`view-${name}`).addEventListener('click', () => {
    view = name;
    anchor = today();
    void renderHistory();
  });
}
function move(direction: 1 | -1) {
  const range = view === 'week' ? weekRange(anchor) : monthRange(anchor);
  anchor = direction === 1 ? addDays(range.end, 1) : addDays(range.start, -1);
  void renderHistory();
}
$('period-previous').addEventListener('click', () => move(-1));
$('period-next').addEventListener('click', () => move(1));

// Coming back to the app after 4am with this page open: yesterday now counts.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('history-screen').hidden && today() !== drawnOn) void renderHistory();
});
