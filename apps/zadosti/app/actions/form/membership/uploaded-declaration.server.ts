import { readUploadedBytes } from '@vednemesicnik/server-kit/capped-body.server.ts'

import { SCAN_LIMIT, type ScanType, scanTypeOf } from '../../../domain/declaration-scan.ts'
import { DECLARATION_FIELD, DETAILS_FIELD, type UploadRefusal } from './upload-form.tsx'

export type UploadedDeclaration =
  | { bytes: Uint8Array<ArrayBuffer>; outcome: 'read'; type: ScanType }
  /** The form comes from a page drawn before a correction, so its sheet states the old details. */
  | { outcome: 'corrected' }
  | { outcome: 'refused'; refusal: UploadRefusal }

/* What a form with one file adds around it: its boundaries and the part's headers. */
const FORM_OVERHEAD = 16 * 1024

/* A file at the limit over a slow mobile network, about 0.6 Mb/s. */
const DEADLINE_MS = 120_000

function refuse(refusal: UploadRefusal): UploadedDeclaration {
  return { outcome: 'refused', refusal }
}

/**
 * The signed declaration out of its form, which no middleware has read (`outside-api.server.ts`):
 * capped while it is read, and known by its content. The name it came with is dropped here.
 *
 * @param details The fingerprint of the draft's details, which the form's page showed too.
 */
export async function readDeclaration(
  request: Request,
  details: string,
): Promise<UploadedDeclaration> {
  let declared = Number(request.headers.get('Content-Length') ?? 0)
  let body = await readUploadedBytes(request, {
    deadlineMs: DEADLINE_MS,
    limit: SCAN_LIMIT + FORM_OVERHEAD,
  })
  if (body === 'cut') return refuse({ kind: 'unsaved' })
  if (body === 'too-large') {
    return refuse({ kind: 'too-large', size: declared > SCAN_LIMIT ? declared : null })
  }

  let form = await formOf(body, request.headers.get('Content-Type') ?? '')
  if (form !== null && form.get(DETAILS_FIELD) !== details) return { outcome: 'corrected' }
  let file = form?.get(DECLARATION_FIELD)
  if (!(file instanceof File) || file.size === 0) return refuse({ kind: 'missing' })
  if (file.size > SCAN_LIMIT) return refuse({ kind: 'too-large', size: file.size })
  let bytes = new Uint8Array(await file.arrayBuffer())
  let type = scanTypeOf(bytes)
  return type === null ? refuse({ kind: 'type' }) : { bytes, outcome: 'read', type }
}

/** The body as a form, or `null` for one that is none. */
async function formOf(
  body: Uint8Array<ArrayBuffer>,
  contentType: string,
): Promise<FormData | null> {
  try {
    return await new Response(body, { headers: { 'Content-Type': contentType } }).formData()
  } catch {
    return null
  }
}
