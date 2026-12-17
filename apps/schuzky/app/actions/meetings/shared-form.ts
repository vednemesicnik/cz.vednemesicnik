import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { domainRefusalMessage } from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'

import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import type { OpenLinkStore } from '../../data/open-links.server.ts'
import type { PendingVoteStore } from '../../data/pending-votes.server.ts'
import { MAX_INVITEES } from '../../domain/public/invitees.ts'
import { votingEndOf } from '../../domain/shared-link-end.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'
import { OPEN_VOTE_SESSION_KEY, openVoteOf, takeOpenVoteView } from './open-vote.ts'
import { renderSent } from './render-sent.tsx'
import type { RenderVisitor } from './render-visitor.tsx'
import { sharedEnded } from './shared-ended.tsx'
import { sharedHeaders } from './shared-headers.ts'

/** The meeting's open link (`17g`): it lets an invitee in, joins a member, asks a visitor. */
export function createSharedFormAction({
  domain,
  guestCookie,
  meetingAt,
  openLinks,
  pendingVotes,
  renderVisitor,
  whoIsAt,
}: {
  /** Without the `@`. */
  domain: string
  guestCookie: Pick<GuestCookie, 'forget'>
  meetingAt: MeetingAccess['meetingAt']
  openLinks: Pick<OpenLinkStore, 'find' | 'join'>
  pendingVotes: Pick<PendingVoteStore, 'find'>
  renderVisitor: RenderVisitor
  whoIsAt: MeetingAccess['whoIsAt']
}) {
  return createAction(routes.meetings.sharedForm, {
    async handler(context) {
      let meeting = await meetingAt(context.params.key)
      if (meeting === null) return new Response('Not Found', { status: 404 })
      let back = routes.meetings.show.href({ key: meeting.key })
      let toMeeting = () => {
        let response = redirect(back, 303)
        for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
        return response
      }

      /* Whoever the meeting already lets in goes to it, whatever the link: an invitee who
         holds a cut-off link reaches the meeting (`17g`). */
      let presence = await whoIsAt(context, meeting)
      if (presence.kind === 'invitee') return toMeeting()

      /* A meeting cookie whose link no longer holds counts for nothing here, and goes, so a
         member who opened a guest's link once still joins. */
      let user = presence.kind === 'nobody' ? null : presence.user
      let forgotten =
        presence.kind === 'ended-cookie' ? await guestCookie.forget(meeting.key) : null
      let shared = (response: Response) => {
        for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
        if (forgotten !== null) response.headers.append('Set-Cookie', forgotten)
        return response
      }

      /* An unknown or cut-off key is the meeting's address without access: `10c`. */
      let found = await openLinks.find(meeting.key, context.params.token)
      if (found === null) return shared(toMeeting())
      if (found.status !== 'open') {
        return shared(sharedEnded(context, { reason: found.status }, meeting.title))
      }

      let votingEnd = votingEndOf(meeting, meeting.state, now())
      if (votingEnd !== null) return shared(sharedEnded(context, votingEnd, meeting.title))

      if (user !== null) {
        let result = await openLinks.join({
          at: now(),
          email: user.email,
          key: context.params.token,
          meetingKey: meeting.key,
          name: user.displayName,
        })
        switch (result) {
          case 'joined':
            flashToast(context, { message: OPEN_LINK_MESSAGES.joined, tone: 'neutral' })
            return shared(toMeeting())
          case 'invited':
            return shared(toMeeting())
          case 'full':
            return shared(sharedEnded(context, { reason: 'full' }, meeting.title))
          case 'closed':
            /* The link or the voting ended while this request ran: its card, from the
               state as it is now. */
            return shared(redirect(routes.meetings.sharedForm.href(context.params), 303))
        }
      }

      /* After a send, once: `17e`'s card, or the form filled again for another address. */
      let view = takeOpenVoteView(context)
      let vote = view === null ? null : openVoteOf(context, meeting.key)
      let linkKey = context.params.token
      if (vote !== null && view === 'sent') {
        return shared(renderSent(context, meeting, linkKey, vote.email))
      }
      if (meeting.invitees.length >= MAX_INVITEES) {
        return shared(sharedEnded(context, { reason: 'full' }, meeting.title))
      }
      if (vote !== null && view === 'edit') {
        let row =
          vote.pendingId === null ? null : await pendingVotes.find(vote.pendingId, meeting.key)
        return shared(
          await renderVisitor(context, meeting, linkKey, {
            choices: row?.choices,
            email: vote.email,
            isEditingEmail: true,
            name: row?.name,
          }),
        )
      }
      /* Opening the chat's link again draws the form empty (`17e`): a pending vote is
         nobody's, not even this browser's, and a send from it replaces only a row for the
         same address. */
      let kept = openVoteOf(context, meeting.key)
      if (kept?.isEditing === true) {
        ;(context.get(Session) as Session).set(OPEN_VOTE_SESSION_KEY, {
          ...kept,
          isEditing: false,
        })
      }
      let isOffDomain = context.url.searchParams.get('error') === 'domain'
      return shared(
        await renderVisitor(
          context,
          meeting,
          linkKey,
          isOffDomain ? { refusal: domainRefusalMessage(domain) } : {},
        ),
      )
    },
  })
}
