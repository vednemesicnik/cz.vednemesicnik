import { canOrganise } from '../../auth/organiser.server.ts'
import { requireUser } from '../../middleware/auth.server.ts'

/**
 * Lets only a member of an organiser group through (`12a`): anybody not signed in goes to the
 * sign-in page, anybody else on the domain gets a bare 403.
 *
 * @param signedIn - What lets a signed-in user through, for an action that answers the rest
 *   otherwise.
 */
export function requireOrganiser(signedIn = requireUser()) {
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, async () => {
      if (await canOrganise(context)) return next()
      return new Response('Forbidden', { status: 403 })
    })
  return middleware
}
