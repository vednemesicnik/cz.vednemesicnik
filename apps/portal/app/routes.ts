import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`.
 */
export const routes = route({
  /* The overview, where a sign-in lands; until the dashboard, the person's sections (`10b`,
     `10c`). `?retry=1` is _Zkusit znovu_. */
  home: get('/'),

  signIn: get('/sign-in'),
  /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
     ahead. */
  signOut: post('/sign-out'),
  google: {
    start: get('/sign-in/google'),
    callback: get('/sign-in/google/callback'),
  },

  /* Nastavení (`20a`), an administrator's only, with its dialogs at their own addresses (`20b`).
     A row is named by its id, so no address reaches a URL or the request log. */
  settings: {
    index: get('/admin/settings'),
    sections: {
      add: get('/admin/settings/sections/new'),
      create: post('/admin/settings/sections/new'),
      edit: get('/admin/settings/sections/:id/edit'),
      update: post('/admin/settings/sections/:id/edit'),
      askRemove: get('/admin/settings/sections/:id/remove'),
      remove: post('/admin/settings/sections/:id/remove'),
    },
    admins: {
      add: post('/admin/settings/admins'),
      askRemove: get('/admin/settings/admins/:id/remove'),
      remove: post('/admin/settings/admins/:id/remove'),
    },
  },
})
