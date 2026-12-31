export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Creates an element. Text is always set as text, never HTML, so names can't inject code. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export const show = (value: number | undefined, unit: string) =>
  value === undefined ? 'unknown' : `${Math.round(value * 10) / 10}${unit}`;

export const whole = (n: number) => Math.round(n).toLocaleString();

/** 800 -> "1.8 lb". Pounds from half a pound up, ounces below. */
export function pounds(grams: number): string {
  const ounces = grams / 28.3495;
  return ounces >= 8 ? `${(ounces / 16).toFixed(1)} lb` : `${ounces.toFixed(1)} oz`;
}

/** 800 -> "800 g (1.8 lb)" */
export function weight(grams: number): string {
  return `${(Math.round(grams * 10) / 10).toLocaleString()} g (${pounds(grams)})`;
}
