import { takeMove } from '@vednemesicnik/server-kit/order.server.ts'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { RefusedAdministrator } from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { LinkStore } from '../../data/links.server.ts'
import type { SectionStore } from '../../data/sections.server.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import type { PageContext } from './change-steps.ts'
import type { RemovalQuestion } from './removal-dialog.tsx'
import type { SectionQuestion } from './section-dialog.tsx'
import { SettingsPage } from './settings-page.tsx'

type PageState = {
  /** The sections' order mode (`20a`). */
  isOrdering?: boolean
  question?: RemovalQuestion
  refusedAdministrator?: RefusedAdministrator
  sectionQuestion?: SectionQuestion
}

/** Draws Settings, with a form as it was refused or a dialog over it. */
export type RenderSettings = (
  context: PageContext,
  person: SignedInPerson,
  state?: PageState,
  init?: ResponseInit,
) => Promise<Response>

/** How many of `items` each section holds, `null` for those with none. */
function countBySection(
  items: readonly { sectionId: string | null }[],
): Map<string | null, number> {
  let counts = new Map<string | null, number>()
  for (let { sectionId } of items) counts.set(sectionId, (counts.get(sectionId) ?? 0) + 1)
  return counts
}

/**
 * The page of Settings (`20a`), for every action that answers with it. Each section's group is
 * asked of the membership service with the administrator's address, through the answers kept for
 * everybody, so a group the service no longer knows shows on its row (`20d`); when the service
 * does not answer, no row says anything. Each row counts its links.
 */
export function createRenderSettings({
  administrators,
  answers,
  domain,
  links,
  sections,
  settingsChanges,
}: {
  administrators: AdministratorStore
  answers: GroupAnswers
  /** Without the `@`. */
  domain: string
  links: LinkStore
  sections: SectionStore
  settingsChanges: SettingsChangeStore
}): RenderSettings {
  return async (context, person, state = {}, init) => {
    let [admins, listed, live, latestChange] = await Promise.all([
      administrators.list(),
      sections.list(),
      links.list(),
      settingsChanges.latest(),
    ])
    let linkCounts = countBySection(live)
    let replies = await Promise.all(
      listed.map((section) => answers.ask(person.email, section.groupEmail)),
    )
    let unknownGroups = new Set(
      listed.filter((_, index) => replies[index]?.status === 'unknown-group').map(({ id }) => id),
    )

    return context.render(
      <SettingsPage
        administrators={admins}
        domain={domain}
        isOrderAsked={state.isOrdering === true}
        latestChange={latestChange}
        linkCounts={linkCounts}
        move={takeMove(context)}
        person={person}
        question={state.question}
        refusedAdministrator={state.refusedAdministrator}
        sectionQuestion={state.sectionQuestion}
        sections={listed}
        toast={takeToast(context)}
        unknownGroups={unknownGroups}
      />,
      init,
    )
  }
}
