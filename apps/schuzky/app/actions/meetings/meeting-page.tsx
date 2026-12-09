import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Meeting } from '../../data/meetings.server.ts'
import { longDay, slotLabel } from '../../domain/time.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PageToast } from '../../ui/toast.server.ts'
import { Document } from '../document.tsx'

export type MeetingPageProps = {
  meeting: Meeting
  /** The organiser's name, or their address while none is known. */
  organiserName: string
  toast?: PageToast
  user: SignedInUser
}

/** `1,5 hodiny`, `2 hodiny`, `45 minut`: a meeting's length in words (`13a`). */
export function durationText(minutes: number): string {
  /* Under an hour, or off the half hour, in minutes: at least 15, so the plural is always _minut_. */
  if (minutes < 60 || minutes % 30 !== 0) return `${minutes} minut`
  let hours = minutes / 60
  let shown = String(hours).replace('.', ',')
  if (hours === 1) return '1 hodina'
  if (!Number.isInteger(hours) || hours <= 4) return `${shown} hodiny`
  return `${shown} hodin`
}

/** Where the meeting takes place: the place, Google Meet, or both (`13a`). */
function placeText(place: string, hasMeet: boolean): string | null {
  if (place !== '' && hasMeet) return `${place} a Google Meet`
  if (hasMeet) return 'Google Meet'
  return place === '' ? null : place
}

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const factsStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '4px',
  lineHeight: 1.5,
  margin: 0,
})

/* Plain text as typed: its line breaks kept, nothing turned into a link (`security.md`). */
const descriptionStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.55,
  margin: 0,
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-line',
})

const slotsTitleStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
})

const slotsStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  gap: '6px',
  margin: 0,
  paddingInlineStart: '1.2em',
})

/**
 * A meeting's page (`13a`) as far as it is built: its title, who organises it, where, how long,
 * what it is about, the proposed dates and the last day of voting. Voting comes next (#1351).
 */
export function MeetingPage(handle: Handle<MeetingPageProps>) {
  return () => {
    let { meeting, organiserName, toast, user } = handle.props
    let where = placeText(meeting.place, meeting.hasMeet)

    return (
      <Document title={meeting.title}>
        <Layout active="meetings" title={meeting.title} toast={toast} user={user}>
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <ParentLink href={routes.home.href()}>Schůzky</ParentLink>
              <PageTitle>{meeting.title}</PageTitle>
            </div>
            <p mix={factsStyle}>
              <span>{tied`Organizuje ${organiserName}`}</span>
              {where === null ? null : <span>{where}</span>}
              <span>{durationText(meeting.durationMinutes)}</span>
            </p>
            {meeting.description === '' ? null : (
              <p mix={descriptionStyle}>{meeting.description}</p>
            )}
            <h2 mix={slotsTitleStyle}>Termíny</h2>
            <ul mix={slotsStyle}>
              {meeting.slots.map((slot) => (
                <li>{slotLabel(slot.startsAt, meeting.durationMinutes)}</li>
              ))}
            </ul>
            <p mix={factsStyle}>{tied`Konec hlasování: ${longDay(meeting.deadline)}.`}</p>
          </div>
        </Layout>
      </Document>
    )
  }
}
