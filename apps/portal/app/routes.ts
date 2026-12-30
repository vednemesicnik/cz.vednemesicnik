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
     A row is named by its id, so no address reaches a URL or the request log. `?order=sections`
     is the sections' order mode. */
  settings: {
    index: get('/settings'),
    /* _Změny Nastavení_ (`20e`): who changed what there, and when. */
    changes: get('/settings/changes'),
    sections: {
      add: get('/settings/sections/new'),
      create: post('/settings/sections/new'),
      edit: get('/settings/sections/:id/edit'),
      update: post('/settings/sections/:id/edit'),
      askRemove: get('/settings/sections/:id/remove'),
      remove: post('/settings/sections/:id/remove'),
      move: post('/settings/sections/:id/move'),
    },
    admins: {
      add: post('/settings/admins'),
      askRemove: get('/settings/admins/:id/remove'),
      remove: post('/settings/admins/:id/remove'),
    },
  },
})

/** The value of `order` that opens Settings' order mode of the sections (`20a`). */
export const ORDER_SECTIONS = 'sections'

/** The query of Settings' order mode of the sections. */
export const ORDER_SECTIONS_QUERY = `?order=${ORDER_SECTIONS}`
