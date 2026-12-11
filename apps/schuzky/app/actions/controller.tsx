import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { forgetSignInEnd } from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { canOrganise, ORGANISER_SESSION_KEY } from '../auth/organiser.server.ts'
import {
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
  USER_SESSION_KEY,
} from '../auth/session.server.ts'
import { SIGN_IN_ERRORS } from '../auth/sign-in.ts'
import { ARCHIVE_PAGE_SIZE, type MeetingStore } from '../data/meetings.server.ts'
import { overviewEntry } from '../domain/overview.ts'
import { atTime, now, parseStamp, stamp } from '../domain/time.ts'
import { requireUser } from '../middleware/auth.server.ts'
import { CurrentMeetingsKey } from '../middleware/current-meetings.server.ts'
import { routes } from '../routes.ts'
import { takeToast } from '../ui/toast.server.ts'
import { ArchivePage } from './archive-page.tsx'
import { OverviewPage } from './overview-page.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type HomeControllerDependencies = {
  /** Without the `@`. */
  domain: string
  meetings: MeetingStore
  signedInUntil: SignedInUntilCookie
}

/** `?page=` as a page of the archive: none is the first, anything but a whole number from 1 is not one. */
function pageOf(value: string | null): number | null {
  if (value === null) return 1
  if (!/^[1-9][0-9]{0,5}$/.test(value)) return null
  return Number(value)
}

/**
 * `/`, the overview of the signed-in user's meetings (`11a`), its archive `/past` (`11d`), and
 * the sign-in (`10a`) and sign-out around them. Google's sign-in and its return have a controller of their own
 * (`google/controller.tsx`).
 */
export default function createHomeController({
  domain,
  meetings,
  signedInUntil,
}: HomeControllerDependencies) {
  return createController(routes, {
    actions: {
      home: {
        middleware: [requireUser()],
        async handler(context) {
          let user = context.auth.identity
          /* The router's middleware has read them; the store is for a mount without it. */
          let summaries =
            context.get(CurrentMeetingsKey)?.summaries ??
            (await meetings.current(user.email, now()))
          return context.render(
            <OverviewPage
              canOrganise={await canOrganise(context)}
              entries={summaries.map((summary) => overviewEntry(summary, user.email))}
              toast={takeToast(context)}
              user={user}
            />,
          )
        },
      },

      archive: {
        middleware: [requireUser()],
        async handler(context) {
          let page = pageOf(context.url.searchParams.get('page'))
          if (page === null) return new Response('Not Found', { status: 404 })

          let user = context.auth.identity
          let { rows, total } = await meetings.archive(user.email, { page }, now())
          let pages = Math.max(1, Math.ceil(total / ARCHIVE_PAGE_SIZE))
          if (page > pages) return new Response('Not Found', { status: 404 })

          return context.render(
            <ArchivePage
              entries={rows.map((summary) => overviewEntry(summary, user.email))}
              page={page}
              pages={pages}
              user={user}
            />,
          )
        },
      },

      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let errorParam = params.get('error')
        let error = SIGN_IN_ERRORS.find((code) => code === errorParam)
        let isSignedOut = params.get('signed-out') === '1'

        // Somebody already in has nothing to do here, unless there is a refusal to read.
        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.home.href(), 303)
        }

        let signedOutAt = parseStamp(context.get(Session).get(SIGNED_OUT_AT_SESSION_KEY))
        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            isSignedOut={isSignedOut}
            redirectTo={redirectTo}
            signedOutAt={signedOutAt === null ? undefined : atTime(signedOutAt)}
          />,
        )
      },

      /**
       * Leaves without asking, onto the signed-out card. The id is rotated, so the old one cannot
       * be replayed, and its row goes with it; the marker goes too, so the next visit is not
       * mistaken for an expiry.
       */
      async signOut(context) {
        let session = context.get(Session)
        session.unset(USER_SESSION_KEY)
        session.unset(ORGANISER_SESSION_KEY)
        session.regenerateId(true)
        session.flash(SIGNED_OUT_AT_SESSION_KEY, stamp(now()))

        let response = redirect(`${routes.signIn.href()}?signed-out=1`, 303)
        response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
        return response
      },
    },
  })
}
