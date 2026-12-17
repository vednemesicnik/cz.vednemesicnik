import type { Handle } from 'remix/component'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessGroupIcon } from '@vednemesicnik/ui/public/access-group-icon/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'

import type { Section } from '../../data/sections.server.ts'
import { routes } from '../../routes.ts'
import { contentsLine, KEEPER_LINE, unknownGroupNote } from './section-words.ts'

export type SectionRowProps = {
  /** How many guides the section holds. */
  guides: number
  /** The membership service no longer knows the section's group (`20d`). */
  isUnknownGroup: boolean
  /** How many links the section holds that are not removed. */
  links: number
  section: Section
}

/**
 * `20a`: one section, its name over its group's address and what is in it; the marked section
 * says so on a third line, and neither it nor a section with links or guides has _Odebrat_. A group the service no longer knows has its note
 * under the row (`20d`).
 */
export function SectionRow(handle: Handle<SectionRowProps>) {
  return () => {
    let { guides, isUnknownGroup, links, section } = handle.props
    let id = String(section.id)
    let isRemovable = !section.keepsContent && links === 0 && guides === 0

    return (
      <AccessRow>
        <AccessWho>
          <AccessGroupIcon />
          <AccessText>
            <AccessName>{section.name}</AccessName>
            <AccessMeta>
              <EmailAddress email={section.groupEmail} />
            </AccessMeta>
            <AccessMeta>{contentsLine(links, guides)}</AccessMeta>
            {section.keepsContent ? <AccessMeta>{`${KEEPER_LINE}.`}</AccessMeta> : null}
          </AccessText>
        </AccessWho>
        <AccessEnd>
          {/* Whole pages: the dialog's `autofocus` only takes effect when a document loads. */}
          <ButtonLink
            data-rmx-document
            href={routes.settings.sections.edit.href({ id })}
            size="sm"
            variant="ghost"
          >
            Upravit
          </ButtonLink>
          {!isRemovable ? null : (
            <ButtonLink
              data-rmx-document
              href={routes.settings.sections.askRemove.href({ id })}
              size="sm"
              tone="danger"
              variant="ghost"
            >
              Odebrat
            </ButtonLink>
          )}
        </AccessEnd>
        {isUnknownGroup ? (
          <AccessNote>
            <Callout tone="warning">
              {unknownGroupNote(section.groupEmail, section.keepsContent)}
            </Callout>
          </AccessNote>
        ) : null}
      </AccessRow>
    )
  }
}

/**
 * `20a`, _Pro všechny_: what everybody signed in sees, which no group holds and nothing here edits,
 * with how many links and shared guides it holds.
 */
export function EveryoneRow(handle: Handle<{ guides: number; links: number }>) {
  return () => (
    <AccessRow>
      <AccessWho>
        <AccessGroupIcon isEveryone />
        <AccessText>
          <AccessName>Pro všechny</AccessName>
          <AccessMeta>každý přihlášený</AccessMeta>
          {handle.props.links === 0 && handle.props.guides === 0 ? null : (
            <AccessMeta>{contentsLine(handle.props.links, handle.props.guides)}</AccessMeta>
          )}
        </AccessText>
      </AccessWho>
    </AccessRow>
  )
}
