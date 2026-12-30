import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** PNG magic bytes: an 8-byte signature every PNG file starts with. */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export const MAX_SIGNATURE_BYTES = 500 * 1024

/** What a refused file is told, by the browser before it is sent and by the server after. */
export const SIGNATURE_REFUSED = tied`Vyberte soubor PNG o velikosti nejvýš 500 kB.`

/** What a form sent without a file is told. */
export const SIGNATURE_MISSING = tied`Vyberte soubor s podpisem.`

/**
 * Checks that the bytes really are a PNG. The type a browser declares is trivially spoofed, so the
 * file is told by its own content.
 */
function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
}

export type SignatureUploadResult = { bytes: Uint8Array; ok: true } | { error: string; ok: false }

/** Whether the bytes of an upload may be stored as a signature. */
export function readSignatureUpload(bytes: Uint8Array): SignatureUploadResult {
  if (bytes.length === 0) return { error: SIGNATURE_MISSING, ok: false }
  if (bytes.length > MAX_SIGNATURE_BYTES || !isPng(bytes)) {
    return { error: SIGNATURE_REFUSED, ok: false }
  }
  return { bytes, ok: true }
}
