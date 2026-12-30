import { get, post, route } from 'remix/routes'

/**
 * The URL contract, shared by the router, links, redirects and tests. Paths are English; the
 * words on the page are Czech.
 *
 * The built client modules are not a route: `serveAssets()` answers them above the routes, so
 * nothing here names `/assets`. Nothing but `api` starts with `/api`: the router keeps the
 * session, the sign-in and CSRF off its paths by their first segment.
 */
export const routes = route({
  /* The overview of one's meetings (`11a`–`11c`), where a sign-in lands. */
  home: get('/'),
  /* _Proběhlé a zrušené_ (`11d`), read only; `?page=` from 2 on. */
  archive: get('/past'),

  signIn: get('/sign-in'),
  /* `POST` only: a link could be followed from somebody else's page or by a browser fetching
     ahead. */
  signOut: post('/sign-out'),
  google: {
    start: get('/sign-in/google'),
    callback: get('/sign-in/google/callback'),
  },

  meetings: {
    /* _Nová schůzka_ (`12a`–`12c`) and its save; an organiser's only. */
    new: get('/new'),
    create: post('/new'),
    /* The invitee picker's suggestions (`12b`): `?q=` searches, `?group=` lists a group's
       members. JSON, never cached, and its query never reaches the request log. */
    directory: get('/new/directory'),
    /* Who is free at the dates the form holds (`12a`). A `POST`, so the addresses stay in the body.
       JSON, never cached; without a sign-in a plain 401, since no page is being opened. */
    newAvailability: post('/new/availability'),
    /* A meeting's page, for its organiser and invitees, a guest by the meeting cookie included;
       anybody else gets `10c`: the not-invited card on the domain, the choice card without a
       sign-in. */
    show: get('/m/:key'),
    /* _Upravit schůzku_ (`14f`) and its save, while the meeting votes; its organiser's only. */
    edit: get('/m/:key/edit'),
    saveEdit: post('/m/:key/edit'),
    /* The same for a new date of the edit form, about the meeting's own invitees. */
    availability: post('/m/:key/availability'),
    /* _Pozvat další_ (`14l`) and its send, while the meeting votes; its organiser's only. */
    invite: get('/m/:key/invite'),
    sendInvite: post('/m/:key/invite'),
    /* An invitee's vote, whole; under the meeting's path, where a guest's cookie reaches. */
    vote: post('/m/:key/vote'),
    /* _Teď ne_ under the nudge to ask for an account (`13b`); a guest's only, sent in the
       background. */
    dismissAccountPrompt: post('/m/:key/account-prompt'),
    /* The organiser's vote form (`14a`): the page with the form in place of the folded line.
       Anybody else is sent to the meeting, where the form always stands. */
    editVote: get('/m/:key/vote'),
    /* A guest's personal link (`10b`): it leaves the meeting cookie and redirects to the meeting,
       so the token is in the address for one redirect only. The request log writes it as
       `/m/{key}/i/…`. */
    openLink: get('/m/:key/i/:token'),
    /* _Poslat odkaz znovu_ (`10c`): the same answer for any address. */
    requestLink: post('/m/:key/link'),
    /* The meeting's open link (`17g`), made to be posted in chats; every name here is `shared…`,
       so none reads like the personal `openLink`. The request log writes it as `/m/{key}/o/…`. */
    sharedForm: get('/m/:key/o/:token'),
    /* The visitor's form (`17c`) and the card's two buttons after it (`17e`), by `intent`:
       `send`, `resend` and `edit`. Logged as `/m/{key}/o/…` like the link itself. */
    sharedSend: post('/m/:key/o/:token'),
    /* The organiser's dialogs at their own addresses (`17a`, `17b`), and their writes. */
    askSharedOn: get('/m/:key/shared/on'),
    sharedOn: post('/m/:key/shared/on'),
    askSharedNew: get('/m/:key/shared/new'),
    sharedNew: post('/m/:key/shared/new'),
    askSharedOff: get('/m/:key/shared/off'),
    sharedOff: post('/m/:key/shared/off'),
    /* _Připomenout_ (`14a`): a reminder to everybody without a vote but the organiser. */
    remind: post('/m/:key/remind'),
    /* _Prodloužit hlasování_ (`14i`), while the meeting waits for its date. */
    askExtend: get('/m/:key/extend'),
    extend: post('/m/:key/extend'),
    /* _Zrušit schůzku?_ (`14q`), until the meeting is cancelled or its event ends. */
    askCancel: get('/m/:key/cancel'),
    cancel: post('/m/:key/cancel'),
    /* _Upravit schůzku_ of a confirmed meeting and its save: its title, description and place,
       until its event ends; its organiser's only. */
    editDetails: get('/m/:key/details'),
    saveDetails: post('/m/:key/details'),
    /* _Změnit termín_ of a confirmed meeting (`14w`): another of its proposed dates. */
    askChangeDate: get('/m/:key/date'),
    changeDate: post('/m/:key/date'),
    /* _Vybrat_ at a date in _Termíny_ (`40b`): `14c` at its own address and its confirmation, the
       date named by its slot's id. */
    askConfirm: get('/m/:key/confirm/:slot'),
    confirm: post('/m/:key/confirm/:slot'),
    /* _Odebrat z pozvaných?_ (`17h`) for somebody who came through the open link, named by the
       invitee's id, so no address reaches a URL. */
    askRemoveInvitee: get('/m/:key/invitees/:id/remove'),
    removeInvitee: post('/m/:key/invitees/:id/remove'),
  },

  settings: {
    index: get('/settings'),
    /* The add form of _Přístup_ (`16a`): an administrator or an organiser group. */
    addAccess: post('/settings/access'),
    /* _Odebrat správce?_ and _Odebrat skupinu?_ (`16b`), dialogs at their own addresses. A row
       is named by its id, so no address reaches a URL or the request log. */
    askRemoveAdmin: get('/settings/admins/:id/remove'),
    removeAdmin: post('/settings/admins/:id/remove'),
    askRemoveGroup: get('/settings/organiser-groups/:id/remove'),
    removeGroup: post('/settings/organiser-groups/:id/remove'),
    /* Which organiser groups the membership service does not know, asked by the page once it
       stands. */
    checkGroups: post('/settings/groups/check'),
    /* _Skupiny k pozvání_ (`16a`): adding a group and its _Odebrat_, which asks no question. */
    invitableGroups: {
      add: post('/settings/invitable-groups'),
      remove: post('/settings/invitable-groups/:id/remove'),
    },
    /* Google's consent for the account the app calls Google's APIs as (`16c`): the way there and
       back. The callback's query never reaches the request log. */
    account: {
      connect: post('/settings/account/connect'),
      callback: get('/settings/account/callback'),
    },
    /* _Kalendář spolku_: the dialog at its own address (`16i`) and the question the page asks about
       the picked calendar once it stands (`16j`). */
    calendar: {
      ask: get('/settings/calendar'),
      save: post('/settings/calendar'),
      check: post('/settings/calendar/check'),
    },
    /* _Změny Nastavení_ (`16k`). */
    changes: get('/settings/changes'),
    /* _Úlohy na pozadí_ (`16d`) and _Spustit teď_. */
    jobs: {
      index: get('/settings/jobs'),
      show: get('/settings/jobs/:job'),
      start: post('/settings/jobs/:job/start'),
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
