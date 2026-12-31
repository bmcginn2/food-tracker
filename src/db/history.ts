// Weekly, monthly and all-time summaries. There is no history table: everything here is
// worked out from the log, so fixing an old day fixes every summary that includes it.
import { addDays, today } from '../day';
import { db } from './db';
import { goalForDay, GOAL_KEYS, type GoalValues } from './goals';
import { totalEntries } from './log';
import { scaleMacros, sumMacros } from './nutrition';
import type { LogEntry, Macros, OptionalNutrient } from './types';

/** How close a day was to its calorie goal. Under and over count the same. */
export const BANDS = [
  { id: 'green', upTo: 100, label: 'Within 100' },
  { id: 'blue', upTo: 250, label: '101 to 250 off' },
  { id: 'yellow', upTo: 400, label: '251 to 400 off' },
  { id: 'red', upTo: Infinity, label: 'More than 400 off' },
] as const;
export type BandId = (typeof BANDS)[number]['id'];

export function bandFor(calories: number, goalCalories: number): BandId {
  const off = Math.abs(Math.round(calories) - Math.round(goalCalories));
  return BANDS.find((b) => off <= b.upTo)!.id;
}

export interface DaySummary {
  day: string;
  macros: Macros;
  incomplete: OptionalNutrient[];
  goal: GoalValues;
  logged: boolean;
  /** Today is still being eaten, so it is shown but not judged or averaged. */
  finished: boolean;
  band?: BandId; // only for finished days with something logged
}

export interface PeriodSummary {
  days: DaySummary[];
  counted: number; // finished days with something logged
  notLogged: number; // finished days with nothing logged, since you started
  bands: Record<BandId, number>;
  /** Per counted day. Missing when there are none. */
  average?: { macros: Macros; goal: GoalValues; incomplete: OptionalNutrient[] };
}

export async function firstLoggedDay(): Promise<string | undefined> {
  return (await db.log.orderBy('day').first())?.day;
}

/** Summarises every day from start to end, including both. */
export async function getPeriod(start: string, end: string): Promise<PeriodSummary> {
  const [entries, goals, first] = await Promise.all([
    db.log.where('day').between(start, end, true, true).toArray(),
    db.goals.orderBy('startDay').toArray(),
    firstLoggedDay(),
  ]);
  const byDay = new Map<string, LogEntry[]>();
  for (const entry of entries) byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);

  const now = today();
  const days: DaySummary[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const dayEntries = byDay.get(day) ?? [];
    const { macros, incomplete } = totalEntries(dayEntries);
    const goal = goalForDay(goals, day);
    const logged = dayEntries.length > 0;
    const finished = day < now;
    const band = logged && finished ? bandFor(macros.calories, goal.calories) : undefined;
    days.push({ day, macros, incomplete, goal, logged, finished, band });
  }

  const counted = days.filter((d) => d.band);
  const bands: PeriodSummary['bands'] = { green: 0, blue: 0, yellow: 0, red: 0 };
  for (const d of counted) bands[d.band!]++;
  return {
    days,
    counted: counted.length,
    notLogged: days.filter((d) => d.finished && !d.logged && first !== undefined && d.day >= first).length,
    bands,
    average: counted.length ? averageOf(counted) : undefined,
  };
}

function averageOf(days: DaySummary[]): NonNullable<PeriodSummary['average']> {
  const { macros } = sumMacros(days.map((d) => d.macros));
  const goal = Object.fromEntries(
    GOAL_KEYS.map((key) => [key, days.reduce((sum, d) => sum + d.goal[key], 0) / days.length]),
  ) as unknown as GoalValues;
  return {
    macros: scaleMacros(macros, 1 / days.length),
    goal,
    incomplete: [...new Set(days.flatMap((d) => d.incomplete))],
  };
}

export interface Bucket {
  start: string;
  end: string;
  counted: number;
  calories?: number; // average per counted day
  goal?: number;
}

/** Groups days into weeks, or into months once there is more than half a year. */
export function bucketDays(days: DaySummary[]): { by: 'week' | 'month'; buckets: Bucket[] } {
  const by = days.length > 26 * 7 ? 'month' : 'week';
  const groups = new Map<string, DaySummary[]>();
  for (const d of days) {
    const key = (by === 'month' ? monthRange(d.day) : weekRange(d.day)).start;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const buckets = [...groups].map(([start, group]) => {
    const counted = group.filter((d) => d.band);
    const average = counted.length ? averageOf(counted) : undefined;
    return {
      start,
      end: (by === 'month' ? monthRange(start) : weekRange(start)).end,
      counted: counted.length,
      calories: average?.macros.calories,
      goal: average?.goal.calories,
    };
  });
  return { by, buckets };
}

export interface Range { start: string; end: string }

/** Sunday to Saturday. */
export function weekRange(day: string): Range {
  const start = addDays(day, -new Date(`${day}T12:00`).getDay());
  return { start, end: addDays(start, 6) };
}

export function monthRange(day: string): Range {
  const start = `${day.slice(0, 7)}-01`;
  const nextMonth = `${addDays(start, 31).slice(0, 7)}-01`; // 31 days on is always next month
  return { start, end: addDays(nextMonth, -1) };
}
