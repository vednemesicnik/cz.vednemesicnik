import { Auth } from 'remix/middleware/auth'

import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { Meeting, MeetingInvitee, MeetingStore } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'
import { type SignedInUser, signInRedirect } from '../../middleware/auth.server.ts'
import { type EndedLink, LinkEndedPage } from './guest-card-page.tsx'
import type { Viewer } from './meeting-page.tsx'
import { NotInvitedPage } from './not-invited-page.tsx'
import type { OrganiserNameOf } from '../../mail/organiser-name.ts'
import type { PageContext } from './page-context.ts'

export type Found = { invitee: MeetingInvitee; meeting: Meeting; organiserName: string }

/** A meeting as somebody it lets in opened it. */
export type FoundMeeting = Found & {
  /** The calendar was asked about the meeting's event for this page and did not answer (`14s`). */
  isCalendarSilent?: boolean
  viewer: Viewer
}

/** Who is at a meeting's address, before anything is answered. */
type Presence =
  /** An invitee: signed in, or a guest by the meeting cookie. */
  | { found: FoundMeeting; kind: 'invitee' }
  /** A meeting cookie whose link no longer holds, and who is signed in, if anybody. */
  | { ended: EndedLink; kind: 'ended-cookie'; user: SignedInUser | null }
  /** A signed-in user who is not invited. */
  | { kind: 'outsider'; organiserName: string; user: SignedInUser }
  | { kind: 'nobody' }

export type MeetingAccess = ReturnType<typeof createMeetingAccess>

/** Who looks at a meeting and as whom, with the answer to whoever may not. */
export function createMeetingAccess({
  guestCookie,
  guestLinks,
  meetings,
  organiserNameOf,
}: {
  guestCookie: Pick<GuestCookie, 'forget' | 'read'>
  guestLinks: Pick<GuestLinkStore, 'resolve'>
  meetings: Pick<MeetingStore, 'find'>
  organiserNameOf: OrganiserNameOf
}) {
  /** The meeting at the address, if the address can name one. */
  async function meetingAt(key: string): Promise<Meeting | null> {
    return /^[A-Za-z0-9_-]{1,64}$/.test(key) ? meetings.find(key, now()) : null
  }

  /** `Odkaz už neplatí` (`10c`), 410, and the meeting's cookie forgotten when it brought one. */
  async function endedLink(
    context: PageContext,
    ended: EndedLink,
    title: string,
    forgetKey?: string,
  ): Promise<Response> {
    let headers = new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    if (forgetKey !== undefined) headers.append('Set-Cookie', await guestCookie.forget(forgetKey))
    return context.render(<LinkEndedPage ended={ended} title={title} />, { headers, status: 410 })
  }

  /**
   * Who looks at the meeting, in this order: a signed-in invitee; a guest by the meeting cookie;
   * a cookie whose link no longer holds; a signed-in user who is not invited; and nobody. A
   * cookie this meeting does not know counts for nothing.
   */
  async function whoIsAt(
    context: PageContext & { request: Request },
    meeting: Meeting,
  ): Promise<Presence> {
    let organiserName = await organiserNameOf(meeting)
    let auth = context.get(Auth) as { identity?: SignedInUser; ok: boolean } | undefined
    let user = auth?.ok === true ? (auth.identity ?? null) : null
    let own = user === null ? undefined : meeting.invitees.find((each) => each.email === user.email)
    if (user !== null && own !== undefined) {
      return {
        found: { invitee: own, meeting, organiserName, viewer: { kind: 'domain', user } },
        kind: 'invitee',
      }
    }

    let token = await guestCookie.read(context.request)
    if (token !== null) {
      let access = await guestLinks.resolve(meeting, token, now())
      if (access.status === 'open') {
        let invitee = meeting.invitees.find((each) => each.id === access.inviteeId)
        if (invitee !== undefined) {
          let viewer: Viewer = { email: invitee.email, kind: 'guest', name: invitee.name ?? '' }
          return { found: { invitee, meeting, organiserName, viewer }, kind: 'invitee' }
        }
      }
      if (access.status === 'revoked') {
        return { ended: { reason: 'revoked' }, kind: 'ended-cookie', user }
      }
      if (access.status === 'ended') return { ended: access.ending, kind: 'ended-cookie', user }
    }

    if (user !== null) return { kind: 'outsider', organiserName, user }
    return { kind: 'nobody' }
  }

  /**
   * The meeting as `whoIsAt` finds its viewer: a cookie whose link no longer holds gets its card
   * and is forgotten, a signed-in user who is not invited gets `10c` with 403, and nobody is the
   * caller's to answer. 404 for no meeting.
   */
  async function viewerFor(
    context: PageContext & { request: Request },
    key: string,
  ): Promise<FoundMeeting | { meeting: Meeting; viewer: null } | Response> {
    let meeting = await meetingAt(key)
    if (meeting === null) return new Response('Not Found', { status: 404 })
    let presence = await whoIsAt(context, meeting)
    switch (presence.kind) {
      case 'invitee':
        return presence.found
      case 'ended-cookie':
        return endedLink(context, presence.ended, meeting.title, meeting.key)
      case 'outsider':
        return context.render(
          <NotInvitedPage
            account={presence.user.email}
            organiserName={presence.organiserName}
            title={meeting.title}
          />,
          { status: 403 },
        )
      case 'nobody':
        return { meeting, viewer: null }
    }
  }

  /**
   * The meeting for its organiser alone, signed in: 404 for no meeting, the sign-in for nobody,
   * 403 for anybody else.
   * The open link's dialogs and writes go through it (`17a`, `17b`).
   */
  async function organisedAt(
    context: PageContext & Parameters<typeof signInRedirect>[0],
    key: string,
  ): Promise<FoundMeeting | Response> {
    let found = await viewerFor(context, key)
    if (found instanceof Response) return found
    if (found.viewer === null) return signInRedirect(context)
    if (found.viewer.kind !== 'domain' || found.viewer.user.email !== found.meeting.organiser) {
      return new Response('Forbidden', { status: 403 })
    }
    return found
  }

  return { endedLink, meetingAt, organisedAt, viewerFor, whoIsAt }
}
