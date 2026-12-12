import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'
import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { Limit, LimitStore } from '../../data/limits.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import { isAddressShaped, normalizeAddress } from '../../domain/public/invitees.ts'
import { now } from '../../domain/time.ts'
import type { Environment } from '../../environment.server.ts'
import type { LinkAgain, SendNotice } from '../../mail/send-notice.server.ts'
import { guestLink } from '../../meetings/links.ts'
import { routes } from '../../routes.ts'
import { LINK_EMAIL_MESSAGES, linkClientLimitMessage, linkLimitMessage } from './guest-link-text.ts'
import { limitKey } from './limit-key.ts'
import { LINK_SENT_SESSION_KEY } from './link-sent.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { noticeMeetingOf } from './notice-meeting.ts'
import type { OrganiserNameOf } from './organiser-name.ts'
import type { RenderChoice } from './render-choice.tsx'

/** _Poslat odkaz znovu_ once per 5 minutes for each typed address, invited or not (`10c`). */
export const LINK_ADDRESS_LIMIT: Limit = { cap: 1, window: Temporal.Duration.from({ minutes: 5 }) }

/** And at most 20 an hour from one client, whatever the addresses (`security.md`). */
export const LINK_CLIENT_LIMIT: Limit = { cap: 20, window: Temporal.Duration.from({ hours: 1 }) }

/** _Poslat odkaz znovu_ (`10c`): the same answer for any address. */
export function createRequestLinkAction({
  environment,
  guestLinks,
  limits,
  limitSecret,
  meetingAt,
  notices,
  organiserNameOf,
  origin,
  renderChoice,
  reportError,
  sendNotice,
}: {
  /** Which client a request comes from, for the limit per IP address. */
  environment: Environment
  guestLinks: Pick<GuestLinkStore, 'replace'>
  limits: LimitStore
  limitSecret: Buffer
  meetingAt: MeetingAccess['meetingAt']
  notices: Pick<NoticeStore, 'mark'>
  organiserNameOf: OrganiserNameOf
  /** Where the app is reached, which the link in the e-mail starts with. */
  origin: string
  renderChoice: RenderChoice
  reportError: ReportError
  sendNotice: SendNotice
}) {
  return createAction(routes.meetings.requestLink, {
    async handler(context) {
      let meeting = await meetingAt(context.params.key)
      if (meeting === null) return new Response('Not Found', { status: 404 })
      let typed = String(context.get(FormData).get('email') ?? '')
      let email = normalizeAddress(typed)
      if (email === '') {
        return renderChoice(
          context,
          meeting.key,
          { email: typed, error: LINK_EMAIL_MESSAGES.missing },
          { status: 400 },
        )
      }
      if (!isAddressShaped(email)) {
        return renderChoice(
          context,
          meeting.key,
          { email: typed, error: LINK_EMAIL_MESSAGES.invalid },
          { status: 400 },
        )
      }

      /* Both limits count every well-formed address, invited or not, so neither the card
         nor the limit's sentence tells who is invited. A counted request older than the
         longest window counts for nothing, swept by every request, refused or not. */
      let at = now()
      await limits.sweep(at.subtract(LINK_CLIENT_LIMIT.window))
      let checks: [kind: 'link-address' | 'link-client', key: string, limit: Limit][] = [
        ['link-address', limitKey(limitSecret, `${meeting.key}:${email}`), LINK_ADDRESS_LIMIT],
        [
          'link-client',
          limitKey(limitSecret, clientAddress(context.request, environment)),
          LINK_CLIENT_LIMIT,
        ],
      ]
      for (let [kind, key, limit] of checks) {
        if (await limits.reserve(kind, key, limit, at)) continue
        let free = await limits.nextFreeAt(kind, key, limit, at)
        let minutes = Math.max(1, Math.ceil(free.since(at).total({ unit: 'minutes' })))
        return renderChoice(
          context,
          meeting.key,
          {
            email: typed,
            refusal:
              kind === 'link-address' ? linkLimitMessage(minutes) : linkClientLimitMessage(minutes),
          },
          { status: 429 },
        )
      }
      let result = await guestLinks.replace({ at, email, meeting })
      if (result.status === 'replaced') {
        let organiserName = await organiserNameOf(meeting)
        let notice: LinkAgain = {
          idempotencyKey: `${meeting.key}:link-again:${result.noticeId}`,
          isGuest: true,
          kind: 'link-again',
          link: guestLink(origin, meeting.key, result.token),
          meeting: noticeMeetingOf(meeting),
          organiser: { email: meeting.organiser, name: organiserName },
          to: email,
        }
        /* Not awaited: an invited address must not answer slower than a stranger's. A deploy
           that closes the database mid-send may leave the notice pending, reported as failed. */
        void sendNotice(notice)
          .then(async (sent) => {
            await notices.mark(result.noticeId, sent.ok ? 'sent' : 'failed')
            if (sent.ok) return
            /* The meeting and the failure only: never an address or a link. */
            reportError(
              new Error(`Link again of meeting ${meeting.key} not sent: ${sent.reason}`),
              'mail',
            )
          })
          .catch(() => {
            reportError(new Error(`Link again of meeting ${meeting.key} failed`), 'mail')
          })
      }

      let session = context.get(Session) as Session
      session.flash(LINK_SENT_SESSION_KEY, { email, meetingKey: meeting.key })
      return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
    },
  })
}
