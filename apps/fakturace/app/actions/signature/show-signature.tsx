import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { readSignaturePage } from './read-signature-page.ts'
import { SignaturePage } from './signature-page.tsx'

/** The signed-in person's own signature, and nobody else's. */
export const showSignature = createAction(routes.signature.index, {
  middleware: [requireMember()],
  async handler(context) {
    let shown = await readSignaturePage(context.get(Repository), context.auth.identity)
    return context.render(<SignaturePage {...shown} />)
  },
})
