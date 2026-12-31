// Daily targets. Changing them starts a new record, so past days keep the goal they had.
import { today } from '../day';
import { db } from './db';
import type { Goal } from './types';

export type GoalValues = Omit<Goal, 'startDay'>;
export const GOAL_KEYS = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar'] as const;

/** Used until you save your own in the app. */
export const STARTING_GOAL: GoalValues = {
  calories: 2550, protein: 165, carbs: 350, fat: 75, fiber: 40, sugar: 75,
};

/** The latest goal set on or before that day. Days before your first goal use the first. */
export function goalForDay(goals: Goal[], day: string): GoalValues {
  const sorted = [...goals].sort((a, b) => a.startDay.localeCompare(b.startDay));
  return sorted.findLast((g) => g.startDay <= day) ?? sorted[0] ?? STARTING_GOAL;
}

export async function getGoal(day = today()): Promise<GoalValues> {
  return goalForDay(await db.goals.toArray(), day);
}

/** Applies from today onward. Saving twice in a day replaces that day's goal. */
export async function setGoal(values: GoalValues): Promise<void> {
  for (const key of GOAL_KEYS) {
    if (!Number.isFinite(values[key]) || values[key] <= 0) throw new Error(`${key} must be more than 0`);
  }
  await db.transaction('rw', db.goals, async () => {
    // The first save also records what applied before it, so past days don't change.
    if ((await db.goals.count()) === 0) await db.goals.put({ ...STARTING_GOAL, startDay: '2000-01-01' });
    await db.goals.put({ ...values, startDay: today() });
  });
}

/** Calories implied by the macros: 4 per gram of protein and carbs, 9 per gram of fat. */
export function caloriesFromMacros(m: Pick<GoalValues, 'protein' | 'carbs' | 'fat'>): number {
  return 4 * m.protein + 4 * m.carbs + 9 * m.fat;
}
