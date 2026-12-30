const SEARCH_COLLATOR = new Intl.Collator('cs', { sensitivity: 'base', usage: 'search' })

/**
 * Whether `haystack` holds `needle`, whatever the case and the accents: _prikladov_ finds
 * _Příkladov_. The collator is the platform's only way to fold accents in a substring search.
 */
export function includesLoosely(haystack: string, needle: string): boolean {
  let length = needle.length
  for (let start = 0; start + length <= haystack.length; start += 1) {
    if (SEARCH_COLLATOR.compare(haystack.slice(start, start + length), needle) === 0) return true
  }

  return false
}
