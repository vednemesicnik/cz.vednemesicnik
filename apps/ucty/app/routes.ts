import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`.
 *
 * A path says what is on it, not who may see it: the administrators' pages (`20a`–`20f`) are the
 * group `admin`, the only part of the app with a session, and the applicant's pages stay without
 * one. The session runs by the group's first segments (`/requests`, `/sign-in`, …), so no public
 * page may start with one of them (`admin-only.server.ts`). Likewise the form parser runs
 * everywhere but the group `api` (`/api`), which reads its own body (`outside-api.server.ts`), so
 * nothing but the API may start with `/api`.
 */
export const routes = route({
  /* The form (`10a`, `10e`), filled in again from the unverified request for _Opravit údaje_. */
  home: get('/'),

  request: {
    /* The form sent: the code goes out, and the browser continues to the code step. */
    create: post('/'),
    code: get('/code'),
    verify: post('/code'),
    resend: post('/code/resend'),
    /* `10c` or `10d`, from what the cookie says once the code was entered. */
    sent: get('/sent'),
  },

  admin: {
    /* The requests' list (`20b`), `?state=waiting|done|declined`: the administrators' first page. */
    index: get('/requests'),
    request: get('/requests/:id'),
    /* _Opravit jméno_ (`20k`), a dialog at its own address over the request. */
    nameDialog: get('/requests/:id/name'),
    correctName: post('/requests/:id/name'),
    /* _Označit jako založené_ (`20d`) and _Zamítnout_ (`20e`), dialogs at their own addresses. */
    doneDialog: get('/requests/:id/done'),
    markDone: post('/requests/:id/done'),
    declineDialog: get('/requests/:id/decline'),
    decline: post('/requests/:id/decline'),
    /* _Poslat znovu_ (`20p`): the decision's e-mail again, with the same key. */
    resendMail: post('/requests/:id/resend'),
    signIn: get('/sign-in'),
    /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
       ahead. */
    signOut: post('/sign-out'),
    google: {
      start: get('/sign-in/google'),
      callback: get('/sign-in/google/callback'),
    },
    settings: get('/settings'),
  },

  api: {
    /* The status API (`30b`), another app's server asking whether a request from an address
       waits. A contract versioned in its path: a different shape is a `/v2` beside this one. */
    requestStatus: post('/api/v1/requests/status'),
  },
})
