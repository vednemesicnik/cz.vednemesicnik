import { crc32, deflateSync } from 'node:zlib'

import { DETAILS_FIELD } from './actions/form/membership/upload-form.tsx'

/*
 * The signed declarations the fake app's applicants send: a page a viewer opens, with nobody's
 * name on it.
 */

function pngChunk(type: string, data: Buffer): Buffer {
  let body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  let length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  let checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

/** A grey picture of an A4 page with lines across it, as a phone's photo of one. */
export function fakePhoto(): Uint8Array<ArrayBuffer> {
  let width = 595
  let height = 842
  let header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  /* Eight bits a pixel, grey. */
  header.set([8, 0, 0, 0, 0], 8)
  let rows = Buffer.alloc((width + 1) * height, 0xf4)
  for (let row = 0; row < height; row += 1) {
    let start = row * (width + 1)
    /* No filter on the row. */
    rows[start] = 0
    if (row > 80 && row < 700 && row % 40 < 2) rows.fill(0x50, start + 60, start + 535)
  }
  let signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return new Uint8Array(
    Buffer.concat([
      signature,
      pngChunk('IHDR', header),
      pngChunk('IDAT', deflateSync(rows)),
      pngChunk('IEND', Buffer.alloc(0)),
    ]),
  )
}

/** A PDF of one A4 page that says what it is. */
export function fakePdf(): Uint8Array<ArrayBuffer> {
  let text = 'BT /F1 24 Tf 60 760 Td (A signed declaration of the fake app) Tj ET'
  let objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let file = '%PDF-1.4\n'
  let offsets = objects.map((object, index) => {
    let offset = file.length
    file += `${index + 1} 0 obj\n${object}\nendobj\n`
    return `${String(offset).padStart(10, '0')} 00000 n \n`
  })
  let start = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}`
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  return new Uint8Array(Buffer.from(file, 'latin1'))
}

/** What the signature page's form carries of the details it shows; empty for another page. */
export function shownDetailsIn(page: string): string {
  let field = new RegExp(`<input[^>]*name="${DETAILS_FIELD}"[^>]*>`).exec(page)?.[0] ?? ''
  return /value="([^"]*)"/.exec(field)?.[1] ?? ''
}
