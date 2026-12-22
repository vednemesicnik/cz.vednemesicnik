import type { RemixNode } from 'remix/component'

import type { AppContext } from '../../router.ts'

/*
 * The answers of the public forms. Nothing of them is kept by a browser or a proxy: each page
 * carries a name and an address, and the code step is bound to one browser.
 */
const NO_STORE = { 'Cache-Control': 'no-store' }

export function seeOther(location: string, setCookie?: string): Response {
  let headers = new Headers({ ...NO_STORE, Location: location })
  if (setCookie !== undefined) headers.set('Set-Cookie', setCookie)
  return new Response(null, { headers, status: 303 })
}

export function privatePage(
  context: AppContext,
  node: RemixNode,
  status = 200,
  setCookie?: string,
) {
  let headers = new Headers(NO_STORE)
  if (setCookie !== undefined) headers.set('Set-Cookie', setCookie)
  return context.render(node, { headers, status })
}

/** For what only a forged form sends: refused before anything is stored. */
export function badRequest(): Response {
  return new Response('Bad Request', { headers: NO_STORE, status: 400 })
}

export function sentForm(context: AppContext): FormData {
  return context.get(FormData) as FormData
}
