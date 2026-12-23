/**
 * Folds diacritics and case, so `redl` finds _Redl_ and `kral` finds _Králová_, and drops what a
 * reader cannot see, such as a zero-width space pasted inside a name.
 */
export function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}|\p{Default_Ignorable_Code_Point}/gu, '')
    .toLowerCase()
}
