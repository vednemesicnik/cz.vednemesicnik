import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`.
 *
 * The administration's pages (`20a`–`20y`) are the group `admin` under `/admin`, the only part of
 * the app with a session; the applicant's pages stay without one. The session runs by that one
 * prefix and its cookie goes nowhere else (`admin-only.server.ts`), so nothing but the
 * administration may start with `/admin`. Likewise the form parser runs everywhere but the group
 * `api` (`/api`), which reads its own body (`outside-api.server.ts`), so nothing but the API may
 * start with `/api`.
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
    /* No page of its own: it leads to the requests' list. */
    index: get('/admin'),
    requests: {
      /* The requests' list (`20b`), `?state=waiting|done|declined`: the administrators' first
         page. */
      index: get('/admin/requests'),
      show: get('/admin/requests/:id'),
      /* _Opravit jméno_ (`20k`), a dialog at its own address over the request. */
      askCorrectName: get('/admin/requests/:id/name'),
      correctName: post('/admin/requests/:id/name'),
      /* _Označit jako založené_ (`20d`) and _Zamítnout_ (`20e`), dialogs at their own addresses. */
      askMarkDone: get('/admin/requests/:id/done'),
      markDone: post('/admin/requests/:id/done'),
      askDecline: get('/admin/requests/:id/decline'),
      decline: post('/admin/requests/:id/decline'),
      /* _Poslat znovu_ (`20p`): the decision's e-mail again, with the same key. */
      resendMail: post('/admin/requests/:id/resend'),
    },
    signIn: get('/admin/sign-in'),
    /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
       ahead. */
    signOut: post('/admin/sign-out'),
    google: {
      start: get('/admin/sign-in/google'),
      callback: get('/admin/sign-in/google/callback'),
    },
    settings: {
      /* Settings (`20f`), the administrator's alone. */
      index: get('/admin/settings'),
      /* A kind's group (`20w`), a dialog at its own address over Settings. */
      askGroup: get('/admin/settings/:kind/group'),
      setGroup: post('/admin/settings/:kind/group'),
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
