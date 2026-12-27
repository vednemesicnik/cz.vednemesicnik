import { isHttpsUrl } from '@vednemesicnik/ui/public/https-url.ts'

/** A piece of a description: its text, or an address that is a link. */
export type DescriptionPart = { isLink: boolean; text: string }

const ADDRESS = /https:\/\/[^\s<>"„“]+/gi

/** A closing bracket belongs to the address only when the address opened it. */
const BRACKETS: Record<string, string> = { ')': '(', ']': '[' }

/**
 * The address without the punctuation of the sentence around it: the full stop after it, the
 * bracket it stands in.
 */
function withoutTrailing(address: string): string {
  let counts = new Map<string, number>()
  for (let character of address) counts.set(character, (counts.get(character) ?? 0) + 1)
  let countOf = (character: string) => counts.get(character) ?? 0
  let end = address.length
  while (end > 0) {
    let last = address.charAt(end - 1)
    let opening = BRACKETS[last]
    if (opening !== undefined) {
      if (countOf(opening) >= countOf(last)) break
      counts.set(last, countOf(last) - 1)
    } else if (!".,;:!?…'’”*_".includes(last)) break
    end -= 1
  }
  return address.slice(0, end)
}

/** A plain-text description cut into its text and its `https:` addresses (`13a`), in order. */
export function descriptionParts(description: string): DescriptionPart[] {
  let parts: DescriptionPart[] = []
  let end = 0
  for (let match of description.matchAll(ADDRESS)) {
    let address = withoutTrailing(match[0])
    if (!isHttpsUrl(address)) continue
    if (match.index > end) parts.push({ isLink: false, text: description.slice(end, match.index) })
    parts.push({ isLink: true, text: address })
    end = match.index + address.length
  }
  if (end < description.length) parts.push({ isLink: false, text: description.slice(end) })
  return parts
}
