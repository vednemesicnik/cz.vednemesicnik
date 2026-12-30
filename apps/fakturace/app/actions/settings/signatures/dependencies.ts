import type { AskSignerStanding } from '../../../auth/signer-standing.server.ts'
import type { AccessGroupStore } from '../../../data/access-groups.server.ts'
import type { RenderSettings } from '../render-settings.tsx'

/** What the actions of _Podpisy_ work with. */
export type SignaturesDependencies = {
  accessGroups: Pick<AccessGroupStore, 'emails'>
  askSignerStanding: AskSignerStanding
  renderSettings: RenderSettings
}
