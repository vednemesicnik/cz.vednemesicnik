import type { PageFailure, WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { firstSegmentOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from './routes.ts'

/**
 * Where Schůzky's error page sends the person (Portál's `31f`). A guest has no account, so within
 * a meeting that exists the way leads to its page, where a guest who lost their link can have it
 * sent again; elsewhere the overview is for members and the note for guests.
 */
export function errorWay({ status, url }: PageFailure): WayOn {
  let key = url.pathname.split('/')[2]
  if (firstSegmentOf(url.pathname) === 'm' && key && (status === 403 || status === 500)) {
    return { link: { href: `/m/${key}`, label: tied`Na schůzku` } }
  }
  return {
    link: { href: routes.home.href(), label: tied`Na přehled schůzek` },
    note: tied`Nemáte účet na doméně spolku? Otevřete znovu odkaz, který jste dostali.`,
  }
}
