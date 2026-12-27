import type { RemixNode } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createMemorySessionStorage } from 'remix/session-storage/memory'

/**
 * For the tests of what only the server draws: the node as the page of a request, since a form
 * reads its token from the request's context.
 */
export async function renderInRequest(node: RemixNode): Promise<string> {
  let router = createRouter({
    middleware: [
      session(createCookie('session', { secrets: ['test'] }), createMemorySessionStorage()),
      csrf(),
      asyncContext(),
    ],
  })
  router.map('*', async () => new Response(await renderToString(node)))
  let answer = await router.fetch(new Request('https://app.vednemesicnik.test/'))
  return await answer.text()
}
