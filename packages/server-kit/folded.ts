/** Folds diacritics and case, so `redl` finds _Redl_ and `kral` finds _Králová_. */
export function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}
