import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../../../auth/session.server.ts'
import { requireEditor } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { confirmActivityAction } from './confirm-activity.ts'
import { showActivityAction } from './show-activity.tsx'

/** `/newsroom/activity/…`: who goes on, the editors-in-chief's alone (`18a`–`18e`). */
export default function createActivityOverviewController(signedInUntil: SignedInUntilCookie) {
  return createController(routes.newsroom.activity, {
    middleware: [requireEditor(signedInUntil)],
    actions: { confirm: confirmActivityAction, index: showActivityAction },
  })
}
