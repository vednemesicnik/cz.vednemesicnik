import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { routes } from '../../routes.ts'
import { renderSignature } from './render-signature.tsx'

/** The signed-in person's own signature, and nobody else's. */
export const showSignature = createAction(routes.signature.index, {
  middleware: [requireMember()],
  handler: (context) => renderSignature(context),
})
