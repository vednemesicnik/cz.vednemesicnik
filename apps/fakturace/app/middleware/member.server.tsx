import type { RemixNode } from 'remix/component'
import { Renderer } from 'remix/middleware/render'
import type { RequestContext } from 'remix/router'
import { formPagePath } from '@vednemesicnik/server-kit/sign-in/form-page.ts'

import { MembershipUnknownPage } from '../actions/access/membership-unknown-page.tsx'
import { MembersOnlyPage } from '../actions/access/members-only-page.tsx'
import type { InvoiceRepository } from '../data/invoice-repository.ts'
import { organisationName } from '../domain/invoice.ts'
import { routes } from '../routes.ts'
import { type Editor, isPage, requireEditor, signedInEditor } from './auth.server.ts'
import { AppOrigin } from './origin.server.ts'
import { Repository } from './repository.server.ts'

/**
 * The address to ask for again: the page itself, or the one a refused form was sent from, since an
 * act's own address may answer no `GET`.
 */
function retryPath(context: RequestContext): string {
  let { method, request, url } = context
  if (method === 'GET' || method === 'HEAD') return url.pathname + url.search
  return formPagePath(request, context.get(AppOrigin) as string, isPage) ?? routes.home.href()
}

/** The refusal of an administrator who is no member, or of whom nobody knows (`2b`). */
async function refuse(context: RequestContext, editor: Editor): Promise<Response> {
  let isOutside = editor.standing === 'outside'
  let status = isOutside ? 403 : 503

  /* A script's request and an image take no page. */
  if (context.request.headers.get('Accept')?.toLowerCase().includes('text/html') !== true) {
    return new Response(isOutside ? 'Forbidden' : 'Service Unavailable', { status })
  }

  let render = context.get(Renderer) as (node: RemixNode, init?: ResponseInit) => Response
  let repository = context.get(Repository) as InvoiceRepository
  let orgName = organisationName(await repository.getSettings())
  let isSignature = context.url.pathname.startsWith(routes.signature.index.href())

  return render(
    isOutside ? (
      <MembersOnlyPage editor={editor} orgName={orgName} />
    ) : (
      <MembershipUnknownPage
        editor={editor}
        orgName={orgName}
        retryHref={retryPath(context)}
        subject={isSignature ? 'signature' : 'invoices'}
      />
    ),
    { status },
  )
}

/**
 * Protects the invoices, the customers and a person's own signature: for members of the listed
 * groups. An administrator who is no member is answered in place, before the action runs, so the
 * answer is the same whether a record exists or not and a form they sent writes nothing.
 */
export function requireMember() {
  let signedIn = requireEditor()
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, () => {
      let editor = signedInEditor(context)
      return editor.standing === 'member' ? next() : refuse(context, editor)
    })
  return middleware
}
