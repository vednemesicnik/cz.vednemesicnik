/*
 * A zero-width space, a soft hyphen, a mark of direction or a byte order mark. The joiners
 * (`\u200c`, `\u200d`) and the Mongolian vowel separator (`\u180e`) are not among them: a name
 * in some scripts is spelled with them.
 */
const INVISIBLE = /(?![\u180e\u200c\u200d])(?=\p{Cf})\p{Default_Ignorable_Code_Point}/gu

/**
 * A line as the roster keeps it and searches for it: in composed letters and single spaces, without
 * the invisible characters a pasted text brings along. They go first, since one can part a letter
 * from its accent, and `\s` takes the byte order mark for a space.
 */
export function plainLine(text: string): string {
  return text.replace(INVISIBLE, '').normalize('NFC').replace(/\s+/g, ' ').trim()
}
