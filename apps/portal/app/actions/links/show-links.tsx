import { createAction } from 'remix/router'

import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { accessOf } from '../../auth/access.server.ts'
import type { RenderLinks } from './render-links.tsx'

/** Odkazy (`15a`), and with `?order=<section>` that section's order mode (`15c`). */
export function createShowLinksAction({ renderLinks }: { renderLinks: RenderLinks }) {
  return createAction(routes.links.index, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      let orderKey = context.url.searchParams.get('order') ?? undefined
      return renderLinks(context, person, membership, { orderKey })
    },
  })
}
