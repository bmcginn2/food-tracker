// The landing page's moon: it waxes from new to full as you approach your calorie goal.
import { BANDS } from './db/history';

export interface MoonPhase {
  light: number; // 0 = new, 1 = full
  words: string;
}

export function moonPhase(eaten: number, goal: number): MoonPhase {
  const near = BANDS[0].upTo; // the same "close enough" that makes a day green
  if (eaten <= 0) return { light: 0, words: 'New moon.\nThe day is yours.' };
  if (eaten > goal + near) return { light: 1, words: 'Past full.' };
  if (eaten >= goal - near) return { light: 1, words: 'Full moon.\nRight on course.' };
  const light = eaten / goal;
  if (light < 0.25) return { light, words: 'A first sliver of light.' };
  if (light < 0.5) return { light, words: 'Waxing. Plenty of night ahead.' };
  if (light < 0.75) return { light, words: 'More than half lit.' };
  return { light, words: 'Almost full.' };
}
