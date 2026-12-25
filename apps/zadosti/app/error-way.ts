import { segmentsOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { PageFailure, WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { canHaveNoGroup, kindById, requestKinds } from './domain/request-kinds.ts'
import { routes } from './routes.ts'

/**
 * Where Žádosti's error page sends the person (Portál's `31f`). Under `/form` they have no account,
 * so they go back to the form they were in, or nowhere: another kind's form would be a guess, and
 * the app has no page that lists them all. Elsewhere the requests are for the deciders.
 */
export function errorWay({ status, url }: PageFailure): WayOn {
  let [, area, kindId = ''] = segmentsOf(url.pathname)
  if (area !== 'form') {
    return { link: { href: routes.admin.index.href(), label: tied`Na žádosti` } }
  }

  let form = Object.values(routes.form).find((each) => each.index.href() === `/form/${kindId}`)
  if (form === undefined) return {}
  /* A form is not found itself while nobody handles its requests. Every kind is looked through: one
     the deployment does not take is closed as well. */
  let kind = kindById(requestKinds({ hasMembership: true, hasRoster: true }), kindId)
  let isNeverClosed = kind !== null && canHaveNoGroup(kind)
  if (status === 404 && !isNeverClosed) return {}

  return {
    /* A code asked for again would go out a second time, unlike the other forms sent again. */
    isResendable: url.pathname !== form.resend.href(),
    link: { href: form.index.href(), label: tied`Na formulář žádosti` },
  }
}
