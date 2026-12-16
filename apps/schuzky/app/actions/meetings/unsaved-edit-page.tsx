import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'

import type { Meeting } from '../../data/meetings.server.ts'
import { isArchived } from '../../domain/meeting-state.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { messageStyle } from '../../ui/message-style.ts'
import { Document } from '../document.tsx'
import { UNSAVED_TITLE } from './edit-text.ts'
import { columnStyle, headStyle } from './form-style.ts'

export type UnsavedEditPageProps = {
  meeting: Meeting
  message: string
  /** What was typed and is not in the meeting, by the field's label. */
  unsaved: readonly { label: string; text: string }[]
  user: SignedInUser
}

const boxStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '12px',
  padding: '16px 20px',
})

const titleStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
})

const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  margin: 0,
  '& dt': { color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' },
  '& dd': {
    color: 'var(--text-primary)',
    margin: 0,
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-line',
  },
})

const backStyle = css({ alignSelf: 'flex-start' })

/**
 * In place of _Upravit schůzku_ when the meeting can be edited no more (`14n`): why, and what was
 * typed as text to select and copy, since a form without a save would look broken.
 */
export function UnsavedEditPage(handle: Handle<UnsavedEditPageProps>) {
  return () => {
    let { meeting, message, unsaved, user } = handle.props
    let back = routes.meetings.show.href({ key: meeting.key })
    return (
      <Document title="Upravit schůzku">
        <Layout
          active={isArchived(meeting.state) ? 'archive' : 'meetings'}
          title="Upravit schůzku"
          user={user}
        >
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <ParentLink href={back}>{meeting.title}</ParentLink>
              <PageTitle>Upravit schůzku</PageTitle>
            </div>
            <div autofocus mix={messageStyle} tabIndex={-1}>
              <Callout tone="error">{message}</Callout>
            </div>
            <section aria-labelledby="unsaved" mix={boxStyle}>
              <h2 id="unsaved" mix={titleStyle}>
                {UNSAVED_TITLE}
              </h2>
              <dl mix={listStyle}>
                {unsaved.map(({ label, text }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <ButtonLink href={back} mix={backStyle} variant="outline">
              Zpět na schůzku
            </ButtonLink>
          </div>
        </Layout>
      </Document>
    )
  }
}
