/*
 * A board's key, which stands in the address of every task on it (`/boards/spolek`). The dialog
 * that adds a board suggests one while the name is typed, and the server checks what was sent, by
 * the same rules.
 */

/** The longest key, as long as the longest name, so a suggested one always fits. */
export const KEY_MAX_LENGTH = 40

const KEY = /^[a-z0-9-]+$/

/** Whether the text has only what a key may hold; its length is not looked at. */
export function hasKeyCharacters(text: string): boolean {
  return KEY.test(text)
}

/** The key a name suggests: `Výbor` → `vybor`, `Ples 2026` → `ples-2026`. */
export function suggestedKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, KEY_MAX_LENGTH)
    .replace(/-$/, '')
}
