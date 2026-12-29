import type { PageFailure, WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from './routes.ts'

/*
 * The error page is drawn outside the router, which alone knows who asked, so the one thing it needs
 * to know of them waits beside their request.
 */
const settingsReaders = new WeakSet<Request>()

/** Notes that whoever sent the request opens Settings and nothing else. */
export function rememberSettingsReader(request: Request): void {
  settingsReaders.add(request)
}

/**
 * Where the error page sends the person (`13a`): to the invoices, or to Settings an administrator
 * whom the list would refuse. Where the list itself did not load there is only trying again.
 */
export function errorWay({ isWrite, status, url }: PageFailure, request: Request): WayOn {
  if (settingsReaders.has(request)) {
    return { link: { href: routes.settings.index.href(), label: tied`Do Nastavení` } }
  }
  if (status === 500 && !isWrite && url.pathname === routes.invoices.index.href()) return {}
  return { link: { href: routes.home.href(), label: tied`Na seznam faktur` } }
}
