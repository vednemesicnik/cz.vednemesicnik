/**
 * A person's name as the roster sync compares it: one Unicode form and single
 * spaces, so that two names that look the same are the same.
 *
 * @param name - The name as stored.
 * @returns The name for comparing, never for showing or saving.
 */
export const normalizePersonName = (name: string): string =>
  name.normalize('NFC').replace(/\s+/g, ' ').trim()
