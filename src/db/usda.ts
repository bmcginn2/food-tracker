// Searches the USDA data shipped with the app (public/usda.json).
// Built by "python scripts/usda.py export". No account, key or server needed.
import { similarity, tokens } from '../text';
import type { Category, FoodInput } from './types';

type Value = number | null;
type Row = [
  id: string, name: string, category: Category,
  values: [number, number, number, number, Value, Value, Value],
  portions: [label: string, grams: number][],
];

let loading: Promise<Row[]> | undefined;

/** Downloaded only when first needed, then kept in memory. */
function loadRows(): Promise<Row[]> {
  loading ??= fetch(`${import.meta.env.BASE_URL}usda.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`USDA data: error ${response.status}`);
      return response.json() as Promise<Row[]>;
    })
    .catch((error) => {
      loading = undefined; // so the next search tries again
      throw error;
    });
  return loading;
}

function toFood([usdaId, name, category, v, portions]: Row): FoodInput & { usdaId: string } {
  const [calories, protein, carbs, fat, fiber, sugar, sodium] = v;
  return {
    usdaId,
    name,
    category,
    per100g: {
      calories, protein, carbs, fat,
      // null means USDA has no figure: leave it out rather than claiming 0
      ...(fiber !== null && { fiber }),
      ...(sugar !== null && { sugar }),
      ...(sodium !== null && { sodium }),
    },
    portions: portions.map(([label, grams]) => ({ label, grams })),
  };
}

/** Every word must match the start of a word in the USDA name. Closest names first. */
export function searchRows(rows: Row[], text: string, limit = 30) {
  const words = tokens(text);
  if (!words.length) return [];
  return rows
    .filter((row) => {
      const nameWords = tokens(row[1]);
      return words.every((w) => nameWords.some((n) => n.startsWith(w)));
    })
    .map((row) => ({ row, score: similarity(text, row[1]) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ row }) => toFood(row));
}

export async function searchUsda(text: string) {
  return searchRows(await loadRows(), text);
}
