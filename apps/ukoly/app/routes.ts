import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`.
 */
export const routes = route({
  /* The overview, where a sign-in lands. `?retry=1` is _Zkusit znovu_ (`10c`), here and on a
     board. */
  home: get('/'),

  /* _Moje úkoly_ (`16a`): what the person solves on all their boards. */
  my: get('/my'),

  signIn: get('/sign-in'),
  /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
     ahead. */
  signOut: post('/sign-out'),
  google: {
    start: get('/sign-in/google'),
    callback: get('/sign-in/google/callback'),
  },

  /* A board, named by the key its administrator gave it; `?order=` is the order mode of a column. */
  board: get('/boards/:key'),
  /* Its archive (`17a`), `?q=` what is looked for in the titles and `?page=` from the second page on. */
  archive: get('/boards/:key/archive'),
  /* The tasks of a board (`13a`, `15a`, `15c`), each named by its number there, which it keeps for good. */
  tasks: {
    add: get('/boards/:key/tasks/new'),
    create: post('/boards/:key/tasks/new'),
    show: get('/boards/:key/tasks/:number'),
    edit: get('/boards/:key/tasks/:number/edit'),
    update: post('/boards/:key/tasks/:number/edit'),
    /* The moves of a task (`13b`), those a dialog asks about first with its question at the same
       address (`14a`–`14c`, `14e`). Every one carries the version of the task but the first two;
       the toast's _Obnovit_ has it in its address, `?version=`. One made from a card says so in
       its address, `?from=board&solver=`, a card dragged there `?from=board&by=drag&solver=`, one
       from _Moje úkoly_ `?from=my`, and leads back there. */
    take: post('/boards/:key/tasks/:number/take'),
    letGo: post('/boards/:key/tasks/:number/let-go'),
    ready: post('/boards/:key/tasks/:number/ready'),
    start: post('/boards/:key/tasks/:number/start'),
    stop: post('/boards/:key/tasks/:number/stop'),
    reopen: post('/boards/:key/tasks/:number/reopen'),
    restore: post('/boards/:key/tasks/:number/restore'),
    askFinish: get('/boards/:key/tasks/:number/finish'),
    finish: post('/boards/:key/tasks/:number/finish'),
    askCancel: get('/boards/:key/tasks/:number/cancel'),
    cancel: post('/boards/:key/tasks/:number/cancel'),
    askRemoveSolvers: get('/boards/:key/tasks/:number/remove-solver'),
    removeSolvers: post('/boards/:key/tasks/:number/remove-solver'),
    askBacklog: get('/boards/:key/tasks/:number/backlog'),
    backlog: post('/boards/:key/tasks/:number/backlog'),
    /* The place of a task in the order of its column, `?order=backlog` or `?order=ready` as in the
       address of the order mode (`12a`), from the board with the drag's `?from=board&by=drag`. */
    order: post('/boards/:key/tasks/:number/move'),
    /* An administrator's alone, with the question at the same address (`14d`). */
    askDelete: get('/boards/:key/tasks/:number/delete'),
    delete: post('/boards/:key/tasks/:number/delete'),
  },

  /* Nastavení (`20a`), an administrator's only, with its dialogs at their own addresses (`20b`,
     `20c`). An administrator is named by the row's id, so no address reaches a URL or the request
     log. */
  settings: {
    index: get('/settings'),
    /* _Změny Nastavení_ (`21a`): who changed what there, and when. */
    changes: get('/settings/changes'),
    boards: {
      add: get('/settings/boards/new'),
      create: post('/settings/boards/new'),
      edit: get('/settings/boards/:key/edit'),
      update: post('/settings/boards/:key/edit'),
      askClose: get('/settings/boards/:key/close'),
      close: post('/settings/boards/:key/close'),
    },
    admins: {
      add: post('/settings/admins'),
      askRemove: get('/settings/admins/:id/remove'),
      remove: post('/settings/admins/:id/remove'),
    },
  },

  api: {
    /* Portál's question of what waits for an address (`apps/portal/docs/architecture.md`
       § Sources): another app's server, so the call carries an envelope signed with
       `SOURCE_SECRET_PORTAL` instead of a session. */
    portal: {
      waiting: post('/api/v1/portal/waiting'),
    },
  },
})
