import type { PageFailure, WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { firstSegmentOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from './routes.ts'

/**
 * Where Publikace's error page sends the person (Portál's `31f`). An author or a provider under
 * `/l/` has no account, so they get the step and never the way to the front page, which would
 * end at the sign-in.
 */
export function errorWay({ url }: PageFailure): WayOn {
  if (firstSegmentOf(url.pathname) === 'l') {
    return { isResendable: true, step: tied`Otevřete znovu odkaz, který jste dostali.` }
  }
  return {
    /* An editor-in-chief lands on the issues and a proofreader on their queue. */
    link: { href: routes.home.href(), label: tied`Do Publikace` },
    note: tied`Nemáte účet na doméně spolku? Otevřete znovu odkaz, který jste dostali.`,
  }
}
