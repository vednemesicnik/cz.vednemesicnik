/** The signed declaration somebody uploads (`10t`, `10u`): which files the app takes. */

export const SCAN_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const

export type ScanType = (typeof SCAN_TYPES)[number]

/** What a stored declaration's name ends with. */
export const SCAN_EXTENSIONS: Record<ScanType, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

/** The most bytes the file may have. */
export const SCAN_LIMIT = 8 * 1024 * 1024

const SIGNATURES: readonly (readonly [ScanType, readonly number[]])[] = [
  ['application/pdf', [0x25, 0x50, 0x44, 0x46]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
]

/**
 * The type of a file by its first bytes, because neither its name nor the type its browser
 * declares says what it holds; `null` for one that is no PDF, JPEG or PNG.
 */
export function scanTypeOf(bytes: Uint8Array): ScanType | null {
  let match = SIGNATURES.find(([, signature]) =>
    signature.every((byte, index) => bytes[index] === byte),
  )
  return match?.[0] ?? null
}
