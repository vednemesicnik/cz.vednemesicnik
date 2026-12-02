import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`.
 *
 * Everything of the administrators sits under `/admin` (`20a`–`20f`), the only part of the app
 * with a session; the applicant's pages stay without one.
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
    /* Until the requests' list (`20b`) exists, a signed-in administrator lands in Settings. */
    index: get('/admin'),
    signIn: get('/admin/sign-in'),
    /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
       ahead. */
    signOut: post('/admin/sign-out'),
    google: {
      start: get('/admin/sign-in/google'),
      callback: get('/admin/sign-in/google/callback'),
    },
    settings: get('/admin/settings'),
  },
})
