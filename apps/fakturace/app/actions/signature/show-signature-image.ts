import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'

/**
 * The bytes of a signature, for the `<img>` on _Váš podpis_ and on the preview of an invoice.
 *
 * Addressed by content and not by person, because the preview shows the signature frozen onto the
 * document by whoever issued it. Private, since no shared cache has any business holding a person's
 * hand, and immutable, since the key is the content.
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

    return new Response(bytes as BufferSource, {
      headers: {
        'Cache-Control': 'private, max-age=31536000, immutable',
        'Content-Length': String(bytes.byteLength),
        'Content-Type': 'image/png',
      },
    })
  },
})
