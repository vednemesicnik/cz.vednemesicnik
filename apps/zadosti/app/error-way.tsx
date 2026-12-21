import type { PageFailure, WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { firstSegmentOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from './routes.ts'

/**
 * Where Žádosti's error page sends the person (Portál's `31f`). An applicant under `/form` has no
 * account, so they stay among the public forms; elsewhere the requests are for the deciders and
 * the note for somebody who came to ask for an account.
 */
export function errorWay({ url }: PageFailure): WayOn {
  let form = routes.form.account.index.href()
  if (firstSegmentOf(url.pathname) === 'form') {
    return {
      /* A code asked for again would go out a second time, unlike the other forms sent again. */
      isResendable: url.pathname !== routes.form.account.resend.href(),
      link: { href: form, label: tied`Na formulář žádosti` },
    }
  }
  return {
    link: { href: routes.admin.index.href(), label: tied`Na žádosti` },
    note: (
      <>
        {tied`Nemáte účet na doméně spolku? `}
        <Link data-rmx-document href={form}>
          {tied`Požádejte o něj.`}
        </Link>
      </>
    ),
  }
}
