import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'

/**
 * The bytes of a signature, for the `<img>` on _Váš podpis_ and on the preview of an invoice.
 *
 * Addressed by content and not by person, because the preview shows the signature frozen onto the
 * document by whoever issued it. A browser may keep it only to ask again every time, so that on a
 * shared computer nobody sees it after its person signed out; the key is the content, so the answer
 * is then one without the bytes.
 */
export const showSignatureImage = createAction(routes.signature.image, {
  middleware: [requireMember()],
  async handler(context) {
    let bytes = await context.get(Signatures).read(context.params.key)

    if (bytes === null) {
      return new Response('Podpis nenalezen.', {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        status: 404,
      })
    }

    let caching = { 'Cache-Control': 'private, no-cache', ETag: `"${context.params.key}"` }
    if (context.request.headers.get('If-None-Match')?.includes(caching.ETag) === true) {
      return new Response(null, { headers: caching, status: 304 })
    }

    return new Response(bytes as BufferSource, {
      headers: {
        ...caching,
        'Content-Length': String(bytes.byteLength),
        'Content-Type': 'image/png',
      },
    })
  },
})
