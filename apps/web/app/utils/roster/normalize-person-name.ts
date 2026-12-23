/**
 * A person's name as the roster sync compares it: one Unicode form, single
 * spaces and no invisible characters, such as a zero-width space pasted inside
 * a surname, so that two names that look the same are the same. The invisible
 * characters go first: one can part a letter from its accent, and `\s` takes
 * the byte order mark for a space.
 *
 * @param name - The name as stored.
 * @returns The name for comparing, never for showing or saving.
 */
export const normalizePersonName = (name: string): string =>
  name
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
