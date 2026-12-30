import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { AccessGroupStore } from '../../../data/access-groups.server.ts'
import type { RenderSettings } from '../render-settings.tsx'

/** What the actions of _Přístup_ work with. */
export type AccessDependencies = {
  accessGroups: AccessGroupStore
  administrators: AdministratorStore
  /** The membership service, its group names recorded as it answers. */
  checkMembership: MembershipCheck
  /** Without the `@`. */
  domain: string
  renderSettings: RenderSettings
}
