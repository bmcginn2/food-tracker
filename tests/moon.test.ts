import { expect, test } from 'vitest';
import { moonPhase } from '../src/moon';
import { nextQuote, QUOTES } from '../src/quotes';

test('the moon grows with the day and is full near the goal', () => {
  const light = (eaten: number) => moonPhase(eaten, 2550).light;
  expect(light(0)).toBe(0);
  expect(light(1275)).toBe(0.5);
  expect(light(2449)).toBeLessThan(1);
  expect(light(2450)).toBe(1); // within 100, the same as a green day
  expect(moonPhase(2650, 2550).words).toContain('Full moon');
  expect(moonPhase(2651, 2550)).toEqual({ light: 1, words: 'Past full.' });
});

test('the words never contain numbers', () => {
  for (let eaten = 0; eaten <= 4000; eaten += 50) {
    expect(moonPhase(eaten, 2550).words).not.toMatch(/\d/);
  }
});

test('a new quote is always different from the last', () => {
  for (const q of QUOTES) for (let i = 0; i < 20; i++) expect(nextQuote(q)).not.toBe(q);
});
