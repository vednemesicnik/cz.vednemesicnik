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

  /* Návody (`12a`–`13e`): a guide is named by its key, set once (decision 10); `new` is the form
     of a new one, so no guide has that key. The delete's question has its address (`13d`). */
  guides: {
    index: get('/guides'),
    add: get('/guides/new'),
    create: post('/guides/new'),
    show: get('/guides/:key'),
    edit: get('/guides/:key/edit'),
    update: post('/guides/:key/edit'),
    askDelete: get('/guides/:key/delete'),
    remove: post('/guides/:key/delete'),
  },

  /* Odkazy (`15a`–`15d`), every signed-in person's to read and a member's of the association to
     keep. `?order=<section>` is the order mode of one section (`15c`), `?section=<section>` the
     section the new link's dialog starts in; a section is its id or `everyone` (Pro všechny). */
  links: {
    index: get('/links'),
    add: get('/links/new'),
    create: post('/links/new'),
    edit: get('/links/:id/edit'),
    update: post('/links/:id/edit'),
    remove: post('/links/:id/remove'),
    restore: post('/links/:id/restore'),
    move: post('/links/:id/move'),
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
