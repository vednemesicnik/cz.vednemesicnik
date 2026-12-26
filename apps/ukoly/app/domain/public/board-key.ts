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

/**
 * The key a new board's dialog shows while its two fields are typed. It follows the name until the
 * person writes a key of their own, and again once they clear it. A key the server refused is
 * theirs to change, so the name leaves it alone.
 *
 * @param sent What the fields hold when the dialog comes: empty, or a refused form's values.
 */
export function createKeySuggestion(sent: { isKeyRefused: boolean; key: string; name: string }) {
  let key = sent.key
  let isFollowing = !sent.isKeyRefused && (key === '' || key === suggestedKey(sent.name))

  function write(typedKey: string): void {
    key = typedKey
    isFollowing = typedKey === ''
  }

  return {
    /**
     * The name was typed.
     *
     * @param keyInField What the key's field holds. When it is not the key known here, the person
     *   wrote it before the script took the field over, so it is kept.
     */
    follow(typedName: string, keyInField: string): void {
      if (!isFollowing) return
      if (keyInField === key) key = suggestedKey(typedName)
      else write(keyInField)
    },
    key: () => key,
    /** The key was typed. */
    write,
  }
}
