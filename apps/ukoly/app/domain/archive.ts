/** How many tasks one page of a board's archive shows (`17a`), as the other apps' lists do. */
export const ARCHIVE_PAGE_SIZE = 20

/** The most characters of a result or a reason in the archive, whose rows lead to the whole of it. */
export const BEGINNING_LENGTH = 100

const CZECH = new Intl.Collator('cs')

/** Names as a Czech list sorts them. */
export function inNameOrder(names: readonly string[]): string[] {
  return [...names].sort(CZECH.compare)
}

/* What a line does not end with before the ellipsis: a mark that ends or joins a sentence, or words
   of one letter, which belong to the next one. A capital, as in _varianta A_, stays. */
const LOOSE_END = /(?:[\s.,;:–-]|\s[aikosuvz](?=\s|$))+$/u

/**
 * How a longer text begins, in one line: whole words up to `BEGINNING_LENGTH` with the ellipsis, or
 * the text as it is when it fits. A word longer than that, such as an address, is cut inside.
 */
export function beginningOf(text: string): string {
  let characters = [...text.trim().replace(/\s+/g, ' ')]
  if (characters.length <= BEGINNING_LENGTH) return characters.join('')
  let kept = characters.slice(0, BEGINNING_LENGTH - 1)
  /* Where the cut falls right behind a word, the word is whole. */
  let end = characters[kept.length] === ' ' ? kept.length : kept.lastIndexOf(' ')
  let beginning = (end <= 0 ? kept : kept.slice(0, end)).join('')
  return `${beginning.replace(LOOSE_END, '')}…`
}
