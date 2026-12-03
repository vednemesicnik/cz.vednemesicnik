/**
 * The address the app proposes for a request when its code is entered (product § The address,
 * decision 5): first name and last name, lower case, without diacritics, joined by a dot; two
 * surnames joined by a hyphen. A number for an address already taken is the administrator's to
 * add in the Admin console, since the app cannot see which are taken (decision 4).
 *
 * `null` when a name keeps no letter or digit once its diacritics are gone, as one written in
 * another script would: the administrator then writes the address themselves.
 */
/** What stands for the proposed address when the name gives none, on the page and in the notice (`20m`, `11e`). */
export const NO_PROPOSED_ADDRESS = 'Z tohoto jména ji navrhnout nelze.'

export function proposeAddress(firstName: string, lastName: string, domain: string): string | null {
  let first = addressPart(firstName)
  let last = addressPart(lastName)
  if (first === '' || last === '' || domain === '') return null
  return `${first}.${last}@${domain}`
}

/* `Nováková Dvořáková` → `novakova-dvorakova`: each word stripped of its marks, a hyphen between. */
function addressPart(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[\s-]+/)
    .map((word) => word.replace(/[^a-z0-9]/g, ''))
    .filter((word) => word !== '')
    .join('-')
}
