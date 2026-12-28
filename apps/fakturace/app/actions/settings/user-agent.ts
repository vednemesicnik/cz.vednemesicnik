/**
 * What a sign-in is called in the list, read off `User-Agent`.
 *
 * Two words — browser and system — and nothing else. `9i` is explicit that the version,
 * the engine and the model stay out: they are not what somebody recognises their own
 * laptop by, and a row that reads *Chrome 141.0.7390.55 · macOS 26.1* is harder to tell
 * from its neighbour than one that reads *Chrome · macOS*.
 *
 * No library and no attempt at completeness. The header is a museum of compatibility lies —
 * every browser claims to be Mozilla, Edge claims to be Chrome, Chrome claims to be Safari —
 * so this reads the few tokens that survive that and gives up on the rest. **Giving up is a
 * normal result, not an error:** the row still says a time and still ends, because a
 * nameless sign-in that could not be ended would be one exception too many in a list whose
 * whole job is ending things.
 */

const UNKNOWN = 'Neznámé zařízení'

/*
 * Order matters, and it is the reverse of how honest the claims are.
 *
 * Every one of these is checked before Chrome and Safari because both of those appear in
 * the others' strings: Edge writes `Chrome/… Safari/… Edg/…`, and matching on the first
 * token found would call every Edge an Edge only by luck.
 */
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\bEdg[A-Za-z]*\//, 'Edge'],
  [/\bOPR\/|\bOpera\//, 'Opera'],
  [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bChrome\/|\bCriOS\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
]

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  // Before Mac: an iPad and an iPhone both say `like Mac OS X`.
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bWindows\b/, 'Windows'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bCrOS\b/, 'ChromeOS'],
  // Last of all: Android says `Linux` too.
  [/\bLinux\b/, 'Linux'],
]

function firstMatch(value: string, table: readonly (readonly [RegExp, string])[]): string | null {
  for (let [pattern, name] of table) {
    if (pattern.test(value)) return name
  }

  return null
}

/** "Chrome · macOS", "Safari · iPhone", or "Neznámé zařízení". */
export function describeUserAgent(userAgent: string | null): string {
  if (userAgent === null || userAgent.trim() === '') return UNKNOWN

  let browser = firstMatch(userAgent, BROWSERS)
  let system = firstMatch(userAgent, SYSTEMS)

  if (browser === null && system === null) return UNKNOWN
  // One half is still a name somebody can pick their own row out by; two dots around an
  // empty word are not.
  if (browser === null) return system!
  if (system === null) return browser

  return `${browser} · ${system}`
}

/** Whether the device has a name of its own — what decides the wording of the toast. */
export function hasDeviceName(description: string): boolean {
  return description !== UNKNOWN
}
