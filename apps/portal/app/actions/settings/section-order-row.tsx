import type { Handle } from 'remix/component'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessGroupIcon } from '@vednemesicnik/ui/public/access-group-icon/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { OrderForm } from '@vednemesicnik/ui/order-form/component.tsx'

import type { Section } from '../../data/sections.server.ts'
import { routes } from '../../routes.ts'

export type SectionOrderRowProps = {
  index: number
  section: Section
  /** The ids of the sections in the order the page shows. */
  seen: readonly string[]
  total: number
}

/**
 * `20a` in the sections' order mode: the section's name over its group's address, with _Výš_ and
 * _Níž_ where _Upravit_ stands otherwise. The row's id is the section's anchor and its key, so the
 * pressed button stays with it when it moves.
 */
export function SectionOrderRow(handle: Handle<SectionOrderRowProps>) {
  return () => {
    let { index, section, seen, total } = handle.props
    let anchor = `section-${section.id}`

    return (
      <AccessRow data-rmx-key={anchor} id={anchor}>
        <AccessWho>
          <AccessGroupIcon />
          <AccessText>
            <AccessName>{section.name}</AccessName>
            <AccessMeta>
              <EmailAddress email={section.groupEmail} />
            </AccessMeta>
          </AccessText>
        </AccessWho>
        <AccessEnd>
          <OrderForm
            action={routes.settings.sections.move.href({ id: String(section.id) })}
            isFirst={index === 0}
            isLast={index === total - 1}
            name={section.name}
            seen={seen}
          />
        </AccessEnd>
      </AccessRow>
    )
  }
}
