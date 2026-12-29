import { Auth } from 'remix/middleware/auth'
import { Renderer } from 'remix/middleware/render'
import type { Middleware } from 'remix/router'
import type { RemixNode } from 'remix/component'

import { isRepositoryError } from '../data/invoice-repository.ts'
import { ProblemPage } from '../actions/problem-page.tsx'
import type { Editor } from './auth.server.ts'

/**
 * Turns a refusal into something a person can read.
 *
 * Every rule this app enforces throws `RepositoryError` with a Czech sentence written for
 * whoever is at the screen — *"Přílohu se nepodařilo načíst z Disku."*, *"Odběratel nemá
 * e-mailovou adresu."* Until this existed, all of them ended at the catch in `fakturace.server.ts`
 * and came back as a bare **500 Internal Server Error**: the sentence went to the server
 * log and the person got nothing to act on.
 *
 * ## This is the floor, not the goal
 *
 * `9g`'s rule is that what **blocks** belongs on the screen it happened on — a banner —
 * and only what finished in the background is a toast. A whole page saying "this did not
 * work" is neither, and it costs the person whatever they had typed.
 *
 * So the screens where that matters catch their own refusals and re-render with the
 * message and the form intact; see the send and resend handlers. This catches what they
 * do not, which is every rule that fires somewhere nobody thought to guard — and there
 * the choice is between a readable page and a blank 500.
 *
 * ## Why 422 and not 500
 *
 * Nothing broke. The request was understood and refused, and the reason is in the body.
 * A 500 would tell a proxy, a log and a monitoring alert that this application is faulty
 * when what happened is that somebody asked for something the rules do not allow.
 */
export function catchProblems(): Middleware {
  return async (context, next) => {
    try {
      return await next()
    } catch (error) {
      if (!isRepositoryError(error)) throw error

      /*
       * Through the context key rather than `context.render`, because this middleware is
       * typed generically — it wraps every controller and knows nothing about them. The
       * key is what `renderWith` installs the shorthand from, so it is the same function.
       */
      let render = context.get(Renderer) as (node: RemixNode, init?: ResponseInit) => Response

      let state = context.get(Auth)
      let editor = state?.ok === true ? (state.identity as Editor) : undefined

      return render(<ProblemPage editor={editor} message={error.message} />, { status: 422 })
    }
  }
}
