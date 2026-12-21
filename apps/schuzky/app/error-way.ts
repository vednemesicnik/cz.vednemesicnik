import type { PageFailure, WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { firstSegmentOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from './routes.ts'

/**
 * Where Schůzky's error page sends the person (Portál's `31f`). A guest has no account, so within
 * a meeting that exists the way leads to its page, where a guest who lost their link can have it
 * sent again; elsewhere the overview is for members and the note for guests. A form refused as not
 * found leads to the meeting too: only its part may be gone, and the note stands under an opened
 * page alone.
 */
export function errorWay({ isWrite, status, url }: PageFailure): WayOn {
  let key = url.pathname.split('/')[2]
  let isMeetingThere = isWrite || status === 403 || status === 500
  if (firstSegmentOf(url.pathname) === 'm' && key && isMeetingThere) {
    return { link: { href: `/m/${key}`, label: tied`Na schůzku` } }
  }
  return {
    link: { href: routes.home.href(), label: tied`Na přehled schůzek` },
    note: tied`Nemáte účet na doméně spolku? Otevřete znovu odkaz na schůzku.`,
  }
}
