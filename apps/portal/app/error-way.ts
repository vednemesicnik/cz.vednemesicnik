import type { WayOn } from '@vednemesicnik/ui/error-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from './routes.ts'

/** Where Portál's error page sends the person: the overview, since every reader has an account. */
export function errorWay(): WayOn {
  return { link: { href: routes.home.href(), label: tied`Na přehled` } }
}
