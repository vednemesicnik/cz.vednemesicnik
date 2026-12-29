import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

/**
 * The hidden field that proves a submission came from a page this app rendered.
 *
 * Every `<form method="post">` in the app needs one. Without it the CSRF middleware
 * refuses the request, which is the point: a form that forgets fails loudly on the
 * first click rather than quietly accepting whatever a third-party page posts at it.
 *
 * ## Why it reads the token instead of being handed it
 *
 * The token is per-session, and the alternative was a `csrfToken` prop threaded from
 * every controller through every page down to `dialog.tsx` and `row-actions.tsx`,
 * which render forms on behalf of callers that have no business knowing about CSRF.
 * `asyncContext()` puts the request in `AsyncLocalStorage`, so the field can ask for
 * the token where it is used — twenty-five forms, none of them changed in shape.
 *
 * That works because the page is rendered inside the request's async context. If a
 * render ever moved outside it, `getContext()` would throw rather than silently emit
 * an empty token, and the tests below it would say so.
 */
export function CsrfField() {
  return () => <input name="_csrf" type="hidden" value={getCsrfToken(getContext())} />
}
