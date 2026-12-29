import { createController } from 'remix/router'

import { isWellFormedIco } from '../../domain/public/registry.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Registry } from '../../middleware/registry.server.ts'
import { routes } from '../../routes.ts'

export default createController(routes.registry, {
  middleware: [requireMember()],
  actions: {
    /**
     * The register's answer, as it came: `found` with the party, `not-found` or `unreachable`.
     *
     * What the answer does to the form is decided in the browser, because only the browser
     * knows what stood in the fields at the press and whether anybody has typed since.
     *
     * A malformed IČO is refused here with `400` and never reaches the register. The island
     * does not send one — it lets the press through as a round trip instead, which draws the
     * field's own error — so this is the answer to a caller that is not the form.
     */
    async lookup(context) {
      let ico = context.url.searchParams.get('ico') ?? ''
      if (!isWellFormedIco(ico)) return new Response(null, { status: 400 })

      return Response.json(await context.get(Registry).lookup(ico), {
        headers: { 'Cache-Control': 'no-store' },
      })
    },
  },
})
