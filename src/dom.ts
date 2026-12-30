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
