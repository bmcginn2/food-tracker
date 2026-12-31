import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from '../src/db/db';
import { setGoal, STARTING_GOAL } from '../src/db/goals';
import { bandFor, bucketDays, getPeriod, monthRange, weekRange } from '../src/db/history';
import { deleteEntry, logManual } from '../src/db/log';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 8, 12)); // Friday, Jan 8
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(() => vi.useRealTimers());
const eat = (day: string, calories: number, protein = 0) =>
  logManual('Meal', { calories, protein, carbs: 0, fat: 0, fiber: 0, sugar: 0 }, day);

test.each([
  [2450, 'green'], [2650, 'green'], [2449, 'blue'], [2800, 'blue'],
  [2299, 'yellow'], [2950, 'yellow'], [2149, 'red'], [2951, 'red'],
] as const)('%i kcal against 2,550 is %s', (calories, band) => {
  expect(bandFor(calories, 2550)).toBe(band);
});

test('weeks run Sunday to Saturday, and months know their length', () => {
  expect(weekRange('2027-01-08')).toEqual({ start: '2027-01-03', end: '2027-01-09' });
  expect(weekRange('2027-01-03').start).toBe('2027-01-03');
  expect(weekRange('2027-01-01').start).toBe('2026-12-27');
  expect(monthRange('2027-02-14')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
  expect(monthRange('2028-02-01').end).toBe('2028-02-29');
  expect(monthRange('2026-12-31')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
});

test('a week is counted, averaged, and leaves today out', async () => {
  await eat('2027-01-04', 2000, 100);
  await eat('2027-01-04', 500, 50); // 2,500: green
  await eat('2027-01-06', 3000, 170); // 450 over: red
  await eat('2027-01-08', 400); // today, unfinished
  const week = await getPeriod('2027-01-03', '2027-01-09');
  expect(week.days).toHaveLength(7);
  expect(week.bands).toEqual({ green: 1, blue: 0, yellow: 0, red: 1 });
  expect(week.counted).toBe(2);
  expect(week.average!.macros.calories).toBe(2750);
  expect(week.average!.macros.protein).toBe(160);
  expect(week.notLogged).toBe(2); // the 5th and 7th, not the 3rd, which was before the first entry
  expect(week.days[5]).toMatchObject({ logged: true, finished: false, band: undefined });
});

test('removing an old entry changes the summary', async () => {
  await eat('2027-01-04', 2500);
  const extra = await eat('2027-01-04', 1000);
  expect((await getPeriod('2027-01-04', '2027-01-04')).bands.red).toBe(1);
  await deleteEntry(extra.id);
  expect((await getPeriod('2027-01-04', '2027-01-04')).bands.green).toBe(1);
});

test('each day is judged by the goal it had', async () => {
  await eat('2027-01-07', 2550);
  await eat('2027-01-08', 2000);
  await setGoal({ ...STARTING_GOAL, calories: 2000 }); // from the 8th
  vi.setSystemTime(new Date(2027, 0, 9, 12));
  const p = await getPeriod('2027-01-07', '2027-01-08');
  expect(p.bands.green).toBe(2);
  expect(p.average!.goal.calories).toBe(2275);
});

test('an empty period has no average', async () => {
  const p = await getPeriod('2027-01-03', '2027-01-09');
  expect(p).toMatchObject({ counted: 0, notLogged: 0, average: undefined });
});

test('all time groups by week, then by month', async () => {
  await eat('2027-01-01', 2000);
  await eat('2027-01-04', 3000);
  const short = bucketDays((await getPeriod('2027-01-01', '2027-01-08')).days);
  expect(short.by).toBe('week');
  expect(short.buckets.map((b) => b.calories)).toEqual([2000, 3000]);
  const long = bucketDays((await getPeriod('2026-06-01', '2027-01-08')).days);
  expect(long.by).toBe('month');
  expect(long.buckets).toHaveLength(8);
  expect(long.buckets.at(-1)!.calories).toBe(2500);
});
