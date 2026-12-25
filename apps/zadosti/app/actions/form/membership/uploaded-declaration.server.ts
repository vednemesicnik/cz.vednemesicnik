import { readUploadedBytes } from '@vednemesicnik/server-kit/capped-body.server.ts'

import { SCAN_LIMIT, type ScanType, scanTypeOf } from '../../../domain/declaration-scan.ts'
import { DECLARATION_FIELD, type UploadRefusal } from './upload-form.tsx'

export type UploadedDeclaration =
  | { bytes: Uint8Array<ArrayBuffer>; ok: true; type: ScanType }
  | { ok: false; refusal: UploadRefusal }

/* What a form with one file adds around it: its boundaries and the part's headers. */
const FORM_OVERHEAD = 16 * 1024

/* A file at the limit over a slow mobile network, about 0.6 Mb/s. */
const DEADLINE_MS = 120_000

function refuse(refusal: UploadRefusal): UploadedDeclaration {
  return { ok: false, refusal }
}

/**
 * The signed declaration out of its form, which no middleware has read (`outside-api.server.ts`):
 * capped while it is read, and known by its content. The name it came with is dropped here.
 */
export async function readDeclaration(request: Request): Promise<UploadedDeclaration> {
  let declared = Number(request.headers.get('Content-Length') ?? 0)
  let body = await readUploadedBytes(request, {
    deadlineMs: DEADLINE_MS,
    limit: SCAN_LIMIT + FORM_OVERHEAD,
  })
  if (body === 'cut') return refuse({ kind: 'unsaved' })
  if (body === 'too-large') {
    return refuse({ kind: 'too-large', size: declared > SCAN_LIMIT ? declared : null })
  }

  let file = await fileOf(body, request.headers.get('Content-Type') ?? '')
  if (file === null || file.size === 0) return refuse({ kind: 'missing' })
  if (file.size > SCAN_LIMIT) return refuse({ kind: 'too-large', size: file.size })
  let bytes = new Uint8Array(await file.arrayBuffer())
  let type = scanTypeOf(bytes)
  return type === null ? refuse({ kind: 'type' }) : { bytes, ok: true, type }
}

/** The form's file, or `null` for a form without one and for a body that is no form. */
async function fileOf(body: Uint8Array<ArrayBuffer>, contentType: string): Promise<File | null> {
  try {
    let form = await new Response(body, { headers: { 'Content-Type': contentType } }).formData()
    let value = form.get(DECLARATION_FIELD)
    return value instanceof File ? value : null
  } catch {
    return null
  }
}
