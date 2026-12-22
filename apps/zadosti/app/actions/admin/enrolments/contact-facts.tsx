import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { dialledNumber } from '../../../domain/phone-number.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import { messageStyle } from '../../../ui/request-detail-style.ts'

export type ContactFactsProps = {
  contactEmail: string
  /** What the applicant would like to do; empty when they wrote nothing. */
  interest: string
  phone: string
}

/* `.addr` in `22-Prihlasky.dc.html`. */
const waysStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 12px',
  minWidth: 0,
})

/**
 * How to reach the applicant, the phone first, and what they would like to do (`22b`). The number
 * reaches WhatsApp only by a click, without the address of the page it came from; whether it is
 * on WhatsApp the app does not know.
 */
export function ContactFacts(handle: Handle<ContactFactsProps>) {
  return () => {
    let { contactEmail, interest, phone } = handle.props
    let dialled = dialledNumber(phone)
    return (
      <>
        <Fact label="Telefon">
          <span mix={waysStyle}>
            <CopyButton href={`tel:${dialled}`} shown={phone} value={phone} />
            <ButtonLink
              href={`https://wa.me/${dialled.slice(1)}`}
              rel="noopener noreferrer"
              size="sm"
              target="_blank"
              variant="outline"
            >
              {tied`Napsat přes WhatsApp`}
              <NewTabMark />
            </ButtonLink>
          </span>
        </Fact>
        <Fact label="Kontaktní e-mail">
          <CopyButton href={`mailto:${contactEmail}`} shown={contactEmail} value={contactEmail} />
        </Fact>
        {interest === '' ? null : (
          <Fact label={tied`Oblast zájmu`}>
            <span mix={messageStyle}>{interest}</span>
          </Fact>
        )}
      </>
    )
  }
}
