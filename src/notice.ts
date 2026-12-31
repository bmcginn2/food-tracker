// A message above the tabs. It stays until dismissed or you change tab, so it can't be missed.
import { $, el } from './dom';

export function hideNotice() {
  $('notice').hidden = true;
}

export function showNotice(text: string, undo?: () => Promise<void>) {
  const button = (textContent: string, onclick: () => void) => el('button', { type: 'button', textContent, onclick });
  $('notice').hidden = false;
  $('notice').replaceChildren(
    el('span', { textContent: text }),
    el('div', { className: 'chips' },
      ...(undo ? [button('Undo', async () => { hideNotice(); await undo(); })] : []),
      button('OK', hideNotice)));
}
