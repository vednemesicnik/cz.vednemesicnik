import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`.
 *
 * The app is signed in from its root, as Publikace is: the administration's pages (`20a`–`20y`),
 * the group `admin`, stand at the top (`/requests`, `/settings`, `/sign-in`). Only two named
 * prefixes run without a session, the sign-in or CSRF (`sessionless.server.ts`): the public forms
 * under `/form/<kind>`, the group `form`, and the API under `/api`, the group `api`. So nothing
 * but a public form may start with `/form`, and nothing but the API with `/api`. The form parser
 * runs everywhere but the API, which reads its own body (`outside-api.server.ts`).
 *
 * The paths from before the app moved to its root (`/admin/…`, `/code`, `/sent`) answer 404: the
 * form had not been used, so no link to them had to keep working.
 */
export const routes = route({
  form: {
    /* A kind of request's public form, one group per kind (`request-kinds.ts`). */
    account: {
      /* The form (`10a`, `10e`), filled in again from the unverified request for _Opravit
         údaje_. */
      index: get('/form/account'),
      /* The form sent: the code goes out, and the browser continues to the code step. */
      create: post('/form/account'),
      code: get('/form/account/code'),
      verify: post('/form/account/code'),
      resend: post('/form/account/code/resend'),
      /* `10c` or `10d`, from what the cookie says once the code was entered. */
      sent: get('/form/account/sent'),
    },
    /* A donation confirmation (`10i`–`10m`), with the account's steps. Every page of it answers
       404 while the kind has no group in Settings. */
    donation: {
      index: get('/form/donation'),
      /* The form sent, or drawn again with an account more or less. */
      create: post('/form/donation'),
      code: get('/form/donation/code'),
      verify: post('/form/donation/code'),
      resend: post('/form/donation/code/resend'),
      sent: get('/form/donation/sent'),
    },
    /* An enrolment to the newsroom (`10n`–`10p`), with the account's steps. Every page of it
       answers 404 while the deployment has no roster to write to, or the kind no group. */
    enrolment: {
      index: get('/form/enrolment'),
      create: post('/form/enrolment'),
      code: get('/form/enrolment/code'),
      verify: post('/form/enrolment/code'),
      resend: post('/form/enrolment/code/resend'),
      sent: get('/form/enrolment/sent'),
    },
    /* An application for membership in the association (`10q`–`10y`): after the code comes the
       signed declaration, and only that sends it. Every page of it answers 404 while the
       deployment does not take the kind, or the kind has no group. */
    membership: {
      index: get('/form/membership'),
      create: post('/form/membership'),
      code: get('/form/membership/code'),
      verify: post('/form/membership/code'),
      resend: post('/form/membership/code/resend'),
      /* The declaration to print, and the signed one uploaded with the application. */
      signature: get('/form/membership/signature'),
      submit: post('/form/membership/signature'),
      /* The A4 sheet alone (`10y`), which the signature page prints. */
      declaration: get('/form/membership/declaration'),
      edit: get('/form/membership/edit'),
      correct: post('/form/membership/edit'),
      /* A dialog at its own address over the signature page (`10x`). */
      askDiscard: get('/form/membership/discard'),
      discard: post('/form/membership/discard'),
      discarded: get('/form/membership/discarded'),
      sent: get('/form/membership/sent'),
    },
  },

  admin: {
    /* No page of its own: it leads to the first queue, or to the sign-in. */
    index: get('/'),
    requests: {
      /* A queue (`20b`, `20x`), `?kind=…&state=waiting|done|declined`: the deciders' first
         page. */
      index: get('/requests'),
      show: get('/requests/:id'),
      /* _Opravit jméno_ (`20k`), a dialog at its own address over the request. */
      askCorrectName: get('/requests/:id/name'),
      correctName: post('/requests/:id/name'),
      /* _Označit jako založené_ (`20d`) and _Zamítnout_ (`20e`), dialogs at their own
         addresses. */
      askMarkDone: get('/requests/:id/done'),
      markDone: post('/requests/:id/done'),
      askDecline: get('/requests/:id/decline'),
      decline: post('/requests/:id/decline'),
      /* _Poslat znovu_ (`20p`): the decision's e-mail again, with the same key. */
      resendMail: post('/requests/:id/resend'),
    },
    /* The two ways a donation request ends (`21c`, `21d`), each a dialog at its own address over
       the request; either one deletes it. */
    donations: {
      askSent: get('/requests/:id/sent'),
      markSent: post('/requests/:id/sent'),
      askEnd: get('/requests/:id/end'),
      end: post('/requests/:id/end'),
    },
    /* The two ways an enrolment is decided (`22d`, `22f`), each a dialog at its own address over
       it. Opening one asks Publikace's roster and decides nothing: it only takes the mark off an
       acceptance the roster says was never written. */
    enrolments: {
      askAccept: get('/requests/:id/accept'),
      accept: post('/requests/:id/accept'),
      askRefuse: get('/requests/:id/refuse'),
      refuse: post('/requests/:id/refuse'),
    },
    memberships: {
      /* An application's signed declaration, the file as it was uploaded (`23b`). */
      scan: get('/requests/:id/scan'),
      /* _Zapsat přijetí_ (`23e`), a dialog at its own address over the application. The `POST`
         without a date finishes an admission that was begun (`23g`). */
      askAdmit: get('/requests/:id/admit'),
      admit: post('/requests/:id/admit'),
      /* _Dokončit bez e-mailu_ (`23h`), a dialog too: the application goes, its e-mail unsent. */
      askFinish: get('/requests/:id/finish'),
      finish: post('/requests/:id/finish'),
      /* _Uzavřít bez přijetí_ (`23i`), a dialog at its own address over the application; it deletes
         the application. */
      askClose: get('/requests/:id/close'),
      close: post('/requests/:id/close'),
    },
    signIn: get('/sign-in'),
    /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
       ahead. */
    signOut: post('/sign-out'),
    google: {
      start: get('/sign-in/google'),
      callback: get('/sign-in/google/callback'),
    },
    settings: {
      /* Settings (`20f`), the administrator's alone. */
      index: get('/settings'),
      /* Who changed what in Settings, and when. */
      changes: get('/settings/changes'),
      /* A kind's group (`20w`), a dialog at its own address over Settings. */
      askGroup: get('/settings/:kind/group'),
      setGroup: post('/settings/:kind/group'),
      /* Connecting the account an admission is filed as (`20z`): to Google's consent and back. */
      account: {
        connect: post('/settings/account/connect'),
        callback: get('/settings/account/callback'),
      },
    },
  },

  api: {
    /* The status API (`30b`), another app's server asking whether a request from an address
       waits. A contract versioned in its path: a different shape is a `/v2` beside this one. */
    requestStatus: post('/api/v1/requests/status'),
    /* Portál's question of what waits for an address (`apps/portal/docs/architecture.md`
       § Sources), signed with `SOURCE_SECRET_PORTAL`: a contract of Portál's, versioned the same
       way. */
    portal: {
      waiting: post('/api/v1/portal/waiting'),
    },
  },
})
