// Goals and backup.
import { today } from './day';
import { createBackup, readBackup, restoreBackup } from './db/backup';
import { caloriesFromMacros, getGoal, GOAL_KEYS, setGoal, type GoalValues } from './db/goals';
import { $ } from './dom';

const form = $<HTMLFormElement>('goal-form');
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;

function readGoals(): GoalValues {
  return Object.fromEntries(GOAL_KEYS.map((k) => [k, Number(field(k).value)])) as unknown as GoalValues;
}

function checkMath() {
  const goal = readGoals();
  const total = Math.round(caloriesFromMacros(goal));
  const gap = total - goal.calories;
  $('goal-math').textContent =
    `Protein, carbs and fat add up to about ${total.toLocaleString()} kcal` +
    (Math.abs(gap) <= 50 ? '.' : `, ${Math.abs(gap).toLocaleString()} ${gap > 0 ? 'more' : 'less'} than your calorie goal.`);
}

export async function renderSettings() {
  const goal = await getGoal();
  for (const key of GOAL_KEYS) field(key).value = String(goal[key]);
  $('goal-message').textContent = '';
  $('backup-message').textContent = '';
  checkMath();
}

form.addEventListener('input', checkMath);
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await setGoal(readGoals());
    $('goal-message').textContent = 'Saved. Applies from today; earlier days keep their old goals.';
  } catch (error) {
    $('goal-message').textContent = (error as Error).message;
  }
});

$('backup-save').addEventListener('click', async () => {
  try {
    const text = JSON.stringify(await createBackup());
    const file = new File([text], `food-tracker-${today()}.json`, { type: 'application/json' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }); // iPhone: opens the share sheet, "Save to Files"
    } else {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') return; // you closed the share sheet
    $('backup-message').textContent = `Backup failed: ${(error as Error).message}`;
  }
});

$<HTMLInputElement>('backup-file').addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const backup = readBackup(await file.text());
    const { log, foods, recipes } = backup.tables;
    const question =
      `Replace everything on this device with the backup from ${new Date(backup.savedAt).toLocaleString()}? ` +
      `It has ${log.length} log entries, ${foods.length} foods and ${recipes.length} recipes.`;
    if (confirm(question)) {
      await restoreBackup(backup);
      await renderSettings();
      $('backup-message').textContent = 'Restored.';
    }
  } catch (error) {
    $('backup-message').textContent = (error as Error).message;
  } finally {
    input.value = ''; // lets you pick the same file again
  }
});
