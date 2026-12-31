// Turning typed text into something comparable. No database, no screen.

/** "Eggs, whole (raw)" -> ["egg", "whole", "raw"] */
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z]+|\d+/g) ?? []).map((w) =>
    w.length < 4 || w.endsWith('ss')
      ? w
      : w.replace(/ies$/, 'y').replace(/(o|ch|sh)es$/, '$1').replace(/s$/, ''),
  );
}

/** 1 = same words, 0 = nothing in common. */
export function similarity(a: string, b: string): number {
  const x = new Set(tokens(a));
  const y = new Set(tokens(b));
  if (!x.size || !y.size) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return (2 * shared) / (x.size + y.size);
}

export const GRAMS_PER = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 } as const;
export type WeightUnit = keyof typeof GRAMS_PER;

export interface ParsedLine {
  name: string;
  quantity?: number;
  unit?: WeightUnit;
  /** A non-weight measure such as "cup" or "large". Needs a food's portions to become grams. */
  measure?: string;
}

const NUMBER = String.raw`\d+\s+\d+/\d+|\d+/\d+|\d*\.?\d+\s?[½¼¾⅓⅔]|\d*\.?\d+|[½¼¾⅓⅔]`;
const UNIT =
  'fl oz|grams?|g|kilograms?|kg|ounces?|oz|pounds?|lbs?|cups?|tablespoons?|tbsps?|teaspoons?|tsps?|' +
  'cloves?|slices?|cans?|fillets?|small|medium|large';
const LEADING = new RegExp(`^(${NUMBER})\\s*(?:(${UNIT})\\b\\.?)?\\s+(?:of\\s+)?(.+)$`, 'i');
const TRAILING = new RegExp(`^(.*?\\S)[\\s:,–-]+(${NUMBER})\\s*(${UNIT})\\.?$`, 'i');
const FRACTIONS: Record<string, number> = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3 };

function toNumber(text: string): number {
  return (text.match(/\d+\/\d+|\d*\.?\d+|[½¼¾⅓⅔]/g) ?? []).reduce((sum, part) => {
    const [top, bottom] = part.split('/').map(Number);
    return sum + (FRACTIONS[part] ?? (bottom ? top / bottom : top));
  }, 0);
}

function readUnit(text = ''): Pick<ParsedLine, 'unit' | 'measure'> {
  const u = text.toLowerCase();
  if (!u) return {};
  if (/^(g|grams?)$/.test(u)) return { unit: 'g' };
  if (/^(kg|kilograms?)$/.test(u)) return { unit: 'kg' };
  if (/^(oz|ounces?)$/.test(u)) return { unit: 'oz' };
  if (/^(lbs?|pounds?)$/.test(u)) return { unit: 'lb' };
  if (/^(tbsp|tablespoon)/.test(u)) return { measure: 'tbsp' };
  if (/^(tsp|teaspoon)/.test(u)) return { measure: 'tsp' };
  return { measure: u.replace(/s$/, '') };
}

/**
 * Reads one ingredient line. All of these work:
 *   800 g ground beef  |  Ground beef: 800g  |  1 1/2 cups rice  |  2 large eggs
 * and "Ground beef: 200g -> 800g" takes the second (whole batch) amount.
 */
export function parseIngredientLine(line: string): ParsedLine | undefined {
  const text = line
    .replace(/^\s*[-•*]\s+/, '')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/:[^:]*(?:->|→)\s*/, ': ')
    .trim();
  if (!text) return undefined;

  const end = TRAILING.exec(text);
  if (end) return { name: end[1].replace(/[:,\s]+$/, ''), quantity: toNumber(end[2]), ...readUnit(end[3]) };
  const start = LEADING.exec(text);
  if (start) return { name: start[3], quantity: toNumber(start[1]), ...readUnit(start[2]) };
  return { name: text };
}
