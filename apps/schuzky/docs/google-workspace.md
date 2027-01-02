# Google Workspace, Google APIs and Apps Script

What Schůzky needs from Google, what Google allows, and what has to be checked in the Admin
console before anything is built. Researched 23 Nov 2026 from Google's documentation; a fact
marked _inferred_ was not stated by Google and must be tried in our tenant; what _was tried_ says when. The association runs
**Google Workspace for Nonprofits**.

## Summary

| Need                                 | Works?                             | How                                                                                                                           | Check first                                                                      |
| ------------------------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Sign-in for domain users             | yes                                | OAuth client of type **Internal**                                                                                             | the client lives in a Cloud project owned by the organisation                    |
| Guests sign in                       | no, and not needed                 | an Internal client refuses anyone outside the org (`org_internal`)                                                            | —                                                                                |
| Free/busy of domain users            | **yes, if the domain shares it**   | `freeBusy.query`, scope `calendar.events.freebusy`, as `schuzky.app@`                                                         | Admin › Calendar › Sharing › internal default is not _No sharing_                |
| Search people                        | yes                                | People API `listDirectoryPeople`, scope `directory.readonly`, as `schuzky.app@`                                               | Admin › Directory › Contact sharing is on                                        |
| Search groups and expand members     | **only groups open to the domain** | Cloud Identity Groups API, `cloud-identity.groups.readonly`, as `schuzky.app@`                                                | the group shows its members to the whole organisation (§ Directory)              |
| Who may organise (group membership)  | yes                                | existing `SCRIPT__Auth__Group_Membership` (admin@)                                                                            | the organiser groups exist on the domain                                         |
| Event in the association's calendar  | yes                                | `events.insert`, scope `calendar.events`, as `schuzky.app@`, `sendUpdates=all`                                                | `schuzky.app@` may make changes to events in it                                  |
| Invitations to external guests       | yes                                | Google sends them with `sendUpdates=all`                                                                                      | the external-invitation setting only warns users, it does not block              |
| Who sees an event's guests           | everybody on the domain            | the shared calendar shows each guest's name, address and answer; an open link's meeting hides the guests from each other only | —                                                                                |
| Google Meet link                     | yes                                | `conferenceData.createRequest`, `conferenceDataVersion=1`                                                                     | Settings says when the picked calendar lacks it (§ The calendars to choose from) |
| App e-mails (invitations, reminders) | yes                                | `SCRIPT__Mail__Send` under the new `schuzky@`, called by the app                                                              | the mailbox and its mail service exist                                           |

## Sign-in

- An **Internal** OAuth client needs no Google verification, even for sensitive scopes such as
  `calendar.events`, has no 100-user cap and shows no unverified-app screen. Only users of the
  organisation can use it. ([1](https://support.google.com/cloud/answer/13464323),
  [2](https://support.google.com/cloud/answer/15549945))
- The `hd` request parameter is a hint. The server checks the `hd` claim of the verified ID
  token; no claim means not a Workspace account. ([3](https://developers.google.com/identity/openid-connect/openid-connect))
- The admin can still mark the app Trusted, Limited or Blocked in API controls. Our tenant needs no
  mark: _Trust internal apps_ is on for the whole organisation and no Google service is restricted. ([4](https://support.google.com/a/answer/13152743))

## Free/busy

- `freeBusy.query` returns busy intervals for every calendar the caller may see at least as
  free/busy. ([5](https://developers.google.com/workspace/calendar/api/concepts/sharing))
- What a colleague may see is the domain default in **Admin console › Calendar › Sharing
  settings › Internal sharing options for primary calendars**: _No sharing_, _Only free/busy
  information_ or _Share all information_, which ours is. A user can override it for their own calendar. With
  _No sharing_ the calendar estimate disappears for everybody who did not share by hand.
  ([6](https://knowledge.workspace.google.com/admin/calendar/set-google-calendar-sharing-options))
- At most **50 calendars per query**; a meeting may have up to 60 invitees, so the app splits the
  query. A calendar the caller cannot see comes back with an error for that calendar only
  (`notFound`, the same for an address nobody has), and the app shows that person as _nevíme_. The
  address of a group is expanded instead: the answer lists its members under `groups` and their
  busy times beside the calendars asked for, 50 of them at most (`calendarExpansionMax`). The app
  asks about people only, but a group's address may be saved as a person while
  the directory does not answer, so the adapter leaves out `groups` and every calendar it did not
  ask for (#1300). Such an address is _nevíme_.
  ([7](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query))
- **Tried on 14 Dec 2026** as `schuzky.app@` (#1449): a colleague's calendar answers. Without
  `calendarExpansionMax` Google answers for **20 calendars** and gives each of the others
  `tooManyCalendarsRequested`, beside an empty `busy`, so the errors are read first; with 50 all of
  them answer. Addresses come back in lower case and times in UTC. A range of 17 months is a 400
  (`timeRangeTooLong`); the app asks by the month.
- **Tried on 15 Dec 2026**: a real group's address asked as a person is left out of `calendars` and
  expanded under `groups`, so the app reads it as _nevíme_.
- Quota: 600 requests per minute per user and project. The app asks for whole
  months and caches each for 10 minutes, so drawing a page again costs none of it.
  ([8](https://developers.google.com/workspace/calendar/api/guides/quota))

## The calendars to choose from

- `calendarList.list` (`calendar.calendarlist.readonly`) gives the calendars in the account's own list,
  with the account's right to each (`accessRole`) and the kinds of conference it allows. The app asks
  for the hidden ones too (`showHidden`), since hiding is only about the view in Google Calendar.
  ([29](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list))
- **A calendar shared with the account is not in the list until the account accepts it** through the
  link in Google's e-mail (tried on 15 Dec 2026: until then Settings says no other calendar is shared).
  Google does not tell one nobody shared from one that waits, so the app names both.
- **What is checked**: the app may write (`accessRole` is `writer`, `writerWithoutPrivateAccess` or
  `owner`), and Meet is allowed (`conferenceProperties.allowedConferenceSolutionTypes` has
  `hangoutsMeet`). ([30](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList))
- **Tried on 15 Dec 2026** with a second calendar shared with `schuzky.app@`:
  - **The lesser right** (_Provádět změny událostí_, private events as free/busy only) is listed as
    `writerWithoutPrivateAccess`, and the app confirmed a date with Meet, changed the texts, moved the
    date and cancelled the meeting with it.
  - **Unshared while the domain still sees the details**, the calendar is listed as `reader`, and
    Settings asks for the right to make changes. **With the domain's view taken away too**, it leaves the
    list, and Settings asks to share it again.
  - **Every calendar the account sees allows Meet**, a new one included, and so does Google's public
    calendar of holidays, which nobody in the tenant owns (tried on 15 Dec 2026, #1454). What the list
    gives seems to follow what the account may use, not whose calendar it is (_inferred_), so a calendar
    without Meet is not to be had short of turning Meet off for `schuzky.app@` in the Admin console,
    which would take it from every meeting. The refusal was tried with a kind of conference no calendar
    allows (§ Calendar events).
- Asked too often, the Calendar API answers 403 as well as 429, with the reason in `errors`
  (`rateLimitExceeded`, `userRateLimitExceeded`, `quotaExceeded`); that is a busy Google, not a lost
  right. ([31](https://developers.google.com/workspace/calendar/api/guides/errors))

## Directory

Three APIs, three different permission models:

| API                              | Non-admin can                                                                         | Groups | Used for                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| People API `listDirectoryPeople` | yes, with Contact sharing on                                                          | no     | the people in the invitee search ([9](https://developers.google.com/people/api/rest/v1/people/listDirectoryPeople))                                    |
| Cloud Identity Groups API        | read the groups and members that each group's settings show to the whole organisation | yes    | groups in the invitee search, expanding a group ([10](https://docs.cloud.google.com/identity/docs/concepts/auth))                                      |
| Admin SDK Directory API          | users in the public view only; groups need admin rights                               | yes    | membership checks, through the membership script under `admin@` ([11](https://developers.google.com/workspace/admin/directory/v1/guides/manage-users)) |

**What an ordinary user reads of groups** was tried in our tenant on 14 Dec 2026 as `schuzky.app@`
(#1298) and compared with the Admin console:

- **The group's own settings decide.** _Who can view members_ set to the whole organisation: the
  members are listed. Set to the group's members: `memberships.list` answers 403, and some such
  groups are missing from `groups.search` as well. Their `groups:lookup` is a 403 too, whose
  message says that the group may not exist, so the two cannot be told apart.
- **Only a group that shows its members to the whole organisation can be invited** (log 0148). The
  app shows a group's members to the organiser, and those invited see each other, so it must not
  know more than the group tells the domain. The groups of the association's leadership and of the
  newsroom keep their members to themselves today, so their people are invited one by one until
  such a group is opened (§ Admin console checklist, step 4).
- **Nested groups** come back as members of type `GROUP` and are expanded by listing each in turn.
  One that refuses its members makes the whole group one that cannot be expanded: the app never
  invites a group in part. `searchTransitiveMemberships` answers as well, although Google documents
  it for the Enterprise and Cloud Identity Premium editions
  ([25](https://docs.cloud.google.com/identity/docs/reference/rest/v1/groups.memberships/searchTransitiveMemberships));
  the app does not lean on it.
- **A member outside the domain** came back with its e-mail, but as type `OTHER`, not `USER`, and
  one on the domain as `USER` (tried on 15 Dec 2026 as `schuzky.app@` with one address outside the
  domain, in a group made for the test and deleted since, whose _Who can view members_ and _Who can
  view member email addresses_ were both the whole organisation, #1454). The app counts an `OTHER`
  outside the domain as a person and invites it as a guest. Not tried: whether a Gmail account comes
  as `OTHER` too, and whether a narrower _Who can view member email addresses_ hides the address.
  ([12](https://knowledge.workspace.google.com/admin/groups/set-organization-wide-policies-for-using-groups))

How the app reads it (`architecture.md` § The directory):

- **People** come from `listDirectoryPeople` with `DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE`, up to 1 000
  a page, and are searched in the app. `searchDirectoryPeople` matches from the start of a word,
  Google does not say what it makes of diacritics, and knowing 60 typed addresses would take 60 calls.
- **A group** is found by its address with `groups:lookup`, named with `groups.get` and listed with
  `memberships.list`. `groups.search` is not used: the app offers only the groups on its own list, so
  it needs no customer id. (`display_name.contains('…')` would not find _Členství_ by _clenstvi_, and
  `customers/my_customer` is a 400.)
- `memberships.list` returns a member's `type` only with `view=FULL` (at most 500 a page, so the
  list is read by pages). It has no
  names, which come from the People API, and a group carries no member count, so the count is the
  length of the list. Service accounts, devices and shared drives among the members are left out; a
  member of type `OTHER` is a person when it has an address outside the domain, and refuses the group
  otherwise.
- A 403 on a group or on one nested in it will not pass by itself, so the directory's `members`
  answers `unknown-group`, which refuses the group, and never `unavailable`, which asks the organiser
  to try again. The exception is a 403 that names the app's own fault, such as an API that is not
  enabled: it says nothing of the group. Settings and the search offer only a group whose members can all be listed.

**The script under `admin@`**, kept since 5 Dec 2026 for the case that a non-admin cannot read
groups, is not built: it would show members a group hides from the domain. A **custom admin role**
with read-only Users and Groups privileges on `schuzky.app@`
([13](https://knowledge.workspace.google.com/admin/users/create-edit-and-delete-custom-admin-roles))
stays turned down: it would make the app account an administrator, which the estate avoids (log
0037: an app identity is neither a mailbox nor an admin).

## Calendar events

- `events.insert` takes `calendar.events`; `sendUpdates=all` has Google tell every guest, external
  ones too, though not always by e-mail (below). ([14](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert))
- **What was tried**, on 14 Dec 2026 in a calendar of nobody in particular with two events deleted
  since, one without guests and one that invited a single account on the domain (#1449), is said at each
  point below. What other people and guests see and get was tried there on 15 Dec 2026 (#1450), with one
  guest on the domain and one with a Gmail address, in Google Calendar, Gmail and Apple's Calendar; those
  events are cancelled too. The own calendar of `schuzky@` was tried on 2 Jan 2027 (#2107), with the
  same two kinds of guests and two events deleted since.
- **The owner of the calendar is the organiser of its events, and Google's e-mails come from the
  organiser's address** (tried). The API has no field for the sender, and [an alias does not
  help](https://support.google.com/a/answer/7504451). So the events stand in the own calendar of
  `schuzky@`, shared with `schuzky.app@`, which stays their creator: the invitation, a change and the
  cancellation of an event written through the API all reached the guest on the domain from `schuzky@`,
  and passed SPF and DKIM as the domain's own. The Gmail guest got none of the three (below); the one
  e-mail they did get from `schuzky@` was the cancellation of an event made by hand in Google Calendar. An event in a
  calendar of nobody in particular has that calendar for its organiser, and its e-mails come from
  `schuzky.app@`.
  - `Reply-To` is `schuzky.app@` even so (tried), a mailbox nobody reads, and the API has no field for
    it either.
  - Meet, and a new time that sets the answers back, work there as below (tried). Not tried in this
    calendar: `If-Match`, a change of the texts alone with the private property, and the retention's
    strip.
  - Google e-mails each guest's answer to the organiser, so to `schuzky@`, unless that calendar's
    settings turn it off (§ Admin console checklist). What `schuzky.app@` writes brings `schuzky@` no
    e-mail (both tried).
- The meeting's organiser is a guest of the event and, without edit rights on the calendar, changes it
  only through Schůzky.
- **A guest who uses Google Calendar may get no e-mail** (tried with a Gmail guest): their own calendar
  decides, and Workspace's e-mail log shows that Google sent none.
  - **The invitation** goes straight into the calendar of a guest who knows the sender, and [is e-mailed
    when it was not added](https://support.google.com/calendar/answer/13159188). On 15 Dec 2026 the same
    guest got it by e-mail, headed as from an unknown sender.
  - **A change and a cancellation** are e-mailed only when the guest has them on in the _Other
    notifications_ of their calendar. With both off none came; once they were on, the cancellation
    did, from `schuzky@`. The event in the calendar changed either way.
  - **A reminder cannot stand in for it**: reminders belong to each person and [are not
    shared](https://developers.google.com/workspace/calendar/api/concepts/reminders) with the guests.
- **Who sees the guests and their answers** (tried): **everybody the calendar is shared with**, so
  everybody on the domain sees each guest of an event in the association's calendar by name, the
  address on hover, and the answers, invited or not. A guest of an ordinary meeting sees the other
  guests and their answers in their own calendar, and Google's invitation lists every guest with the
  address. An invited organiser is such a guest, so the app does not repeat the answers. In a meeting
  that had an open link (`guestsCanSeeOtherGuests: false`) a guest sees only themselves, and the
  invitation says the list is hidden at the organiser's request: the hidden list hides guests from the
  other guests only, never from whoever sees the calendar. An answer changes the event's `etag`. The
  Android help adds that the guest list is hidden above 50 guests.
  ([23](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events),
  [24](https://support.google.com/calendar/answer/37161))
- A service account without domain-wide delegation **cannot add attendees**; that, and the reach
  of delegation over every user's data, is why the app uses a real account, not a service
  account. ([15](https://knowledge.workspace.google.com/admin/apps/control-api-access-with-domain-wide-delegation))
- **The app chooses the event's `id`** and saves it before `events.insert`: base32hex (`a–v`,
  `0–9`), 5 to 1024 characters, unique in the calendar, and a second insert under it is refused
  with 409 (`duplicate`), deleted events included (tried). That is the retry key after a lost answer: the app reads the
  id with `events.get` before it inserts again. ([14](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert))
- **`events.get`** (tried) answers 304 to the event's `etag` in `If-None-Match`, also when only some
  `fields` are asked for. A deleted event is a 200 with the status `cancelled`, even to its last `etag`.
  **An id that was never used and a calendar the account cannot see give the same 404**, so the app then
  asks the calendar itself: `events.list` with `maxResults=1&fields=accessRole` reads no event and
  answers 200 with the account's right, or 404. A right to free/busy only does not count: an event may
  be there unseen.
- **The description is HTML to Google Calendar** (tried): `<b>` in it makes the text bold and the tag is not shown, although
  the API returns it as it was sent. The app escapes `<` and `>` only, so people read what the
  organiser typed; line breaks stay and an address becomes a link. Google's e-mails of the invitation, the
  change and the cancellation draw it the same way in Gmail (tried). **Apple's Calendar shows an escape as
  it stands** (`&amp;`, `&lt;b&gt;`) and breaks a link that carries one, while a lone `&` reads as typed
  in Google Calendar and Gmail too (tried), so `&` is sent as typed. The title is plain text to the app.
- **`events.delete` with `sendUpdates=all`** has Google tell every guest of the cancellation and takes the same
  scope; a success is a 204 without a body. A deleted event answers 410 (tried), and Google does not say who deleted it
  nor whether the guests were told. A 404 may also mean that the app lost access to the calendar, so
  it counts as a failure. The retention deletes with `sendUpdates=none`, which Google documents as
  telling nobody, only the event a cancelled meeting still has.
  ([20](https://developers.google.com/workspace/calendar/api/v3/reference/events/delete))
- **`events.patch` with `sendUpdates=all`** changes only the fields it carries, so the guests and Meet
  stay, and has Google tell every guest of the change, under the same scope. With `If-Match` and the event's
  `etag`, Google answers 412 when the event has changed since and writes nothing; the guide names updates
  and deletes, and `patch` obeys it too (tried). An event deleted meanwhile is a 412 as well, not a 410. A
  new time keeps Meet, and an empty `location` clears the place (both tried). A new time sets every
  guest's answer back to _needsAction_; a change of the texts alone keeps them (both tried). ([21](https://developers.google.com/workspace/calendar/api/guides/version-resources))
- **The retention strips a past meeting's event** with `events.get` of `status,etag,description,attendees`
  and an `events.patch` under that `etag` with `sendUpdates=none`, carrying the guests it keeps and an
  empty description. Google replaces the whole list of guests on a patch, so the kept ones go back with
  every field they were read with, `responseStatus` included. After a 404 it reads as `read` does, and
  only a calendar that answers without the event lets the meeting go. Tried on 15 Dec 2026 (#1463)
  in the association's calendar with a past event, one invitee on the domain and one Gmail address:
  the Gmail address got no e-mail and kept its own copy of the event; the invitee on the domain kept
  the event in their calendar without the description and as its only guest, the Meet link stayed,
  and the answer `needsAction` came back as it was. A second strip
  found nothing to take off and sent no patch. The test event was deleted afterwards.
- **`extendedProperties.private`** belongs to the event in the calendar it was written to. A name holds
  up to 44 characters and a value up to 1 024; Google drops a longer name and cuts a longer value
  without an error. `patch` leaves the other properties as they are, `update` deletes those it does not
  carry. A change of the texts carries its id there, which is how the app knows it after a
  lost answer. A `patch` stores it and `events.get` returns it, and an edit of the place by a manager in
  Google Calendar, sent without notifying the guests, keeps it; the meeting's page still answers after
  (both tried).
  ([22](https://developers.google.com/workspace/calendar/api/guides/extended-properties))
- Meet: `conferenceData.createRequest` with a unique `requestId` and `conferenceDataVersion=1`;
  creation is asynchronous (`pending` → `success`). The link was in the answer to the insert each time it
  was tried, about a second later; the event's `etag` changes once more right after. A calendar that does not allow
  the kind of conference asked for refuses the whole event with a 400 (`invalid`), which says nothing of
  Meet, so the app then asks the list of calendars (tried with a kind no calendar allows). Nonprofits include Meet for up to 100–150
  participants (sources differ), without recording.
- Calendar use limits: about 2 000 e-mails to external guests per day and account, stricter and
  unpublished for Nonprofits. Schůzky stays far below. ([16](https://knowledge.workspace.google.com/admin/calendar/avoid-calendar-use-limits))

## Tokens

- **Internal** clients do not get the 7-day refresh-token expiry of External apps in Testing. A
  token still dies when revoked, **after 6 months unused**, when the admin restricts the service,
  or past 100 tokens per account and client. ([17](https://developers.google.com/identity/protocols/oauth2))
- **Google may take more than 5 seconds to give an access token**: so it did in 2 of some 15 tries on
  14 Dec 2026, otherwise within a fraction of a second. A read of the calendar then counts as unanswered, while
  the request for the token goes on and serves the next one. A token is kept in memory until shortly before it ends.
- **A new meeting that invites a group of four and two people** took 0.76 to 0.91 s on a just-started
  process with a new token, in three tries on 15 Dec 2026, e-mails left out. A page's e-mails start at
  most 40 s after its request began (`architecture.md` § E-mails).
- `schuzky.app@` is used every day, so its token stays alive. It is the only token the app keeps.
- `schuzky.app@` takes a seat; Nonprofits is free up to 2 000 users (300 until support raises it).
  ([18](https://knowledge.workspace.google.com/admin/getting-started/editions/google-workspace-for-nonprofits-edition))

## The app account's scopes

Settings asks for all of them in one consent, so the account is connected once. Checked against
Google's reference on 14 Dec 2026; each is under `https://www.googleapis.com/auth/`.

| For                             | Scope                            | Why not a narrower one                                                                                       |
| ------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Free/busy of domain users       | `calendar.events.freebusy`       | `calendar.freebusy` is described as the availability in one's own calendars                                  |
| Events, their changes and reads | `calendar.events`                | `calendar.events.owned` and `calendar.app.created` leave out a calendar that is only shared with the account |
| The calendars to choose from    | `calendar.calendarlist.readonly` | —                                                                                                            |
| People                          | `directory.readonly`             | the only one `listDirectoryPeople` takes                                                                     |
| Groups and their members        | `cloud-identity.groups.readonly` | —                                                                                                            |

`freeBusy.query` accepts both free/busy scopes; a colleague's calendar answers under the chosen
one (tried on 14 Dec 2026). A change of the list means connecting the account
again. ([26](https://developers.google.com/workspace/calendar/api/auth),
[27](https://developers.google.com/people/api/rest/v1/people/listDirectoryPeople),
[28](https://docs.cloud.google.com/identity/docs/reference/rest/v1/groups.memberships/list))

## Apps Script

Quotas for a Workspace account ([19](https://developers.google.com/apps-script/guides/services/quotas)):
1 500 e-mail recipients a day (2 000 inside the domain), 50 per message, 6 minutes per run,
100 000 URL fetches a day. Enough for the mail service and the directory scripts.

Calendar and the People and Groups APIs are called **from the app**, not through Apps Script:
better error handling and quotas, and no extra web app to secure. Apps Script keeps what it
already does in the estate: sending from a mailbox and admin-only directory lookups.

## Admin console checklist

1. Cloud project owned by the organisation; OAuth consent screen **Internal**; the Cloud Identity
   API, the People API and the Google Calendar API enabled in it; in API controls _Trust internal apps_ on, so the client needs no mark. The
   OAuth client returns to `<APP_ORIGIN>/sign-in/google/callback` and
   `<APP_ORIGIN>/settings/account/callback`.
2. Calendar › Sharing: the internal default is not _No sharing_. Ours is _Share all information_ for
   every organisational unit (read on 14 Dec 2026) and stays so. The app itself needs free/busy only, but the association's calendar (item 6) is
   seen by the domain through this default, so narrowing it hides the meetings from everybody.
3. Directory › Contact sharing on.
4. Groups: each group to invite, and every group nested in it, has _Who can view members_ and _Who
   can view member email addresses_ set to the whole organisation, as the test group of #1454 had
   (in Google Groups' settings of the group; the Admin console shows only some of them). That shows
   its members, external addresses included, to everybody on the domain, so a group is opened only
   when that is meant.
5. A user `schuzky.app@vednemesicnik.cz` with a strong password and 2-step verification by a
   hardware key or the admin's backup codes, no mailbox use.
6. The own calendar of the mailbox `schuzky@` (item 7):
   - the domain sees its events in full, as our internal default gives it (item 2);
   - it is shared with `schuzky.app@` to make changes and see all event details (_Provádět změny a
     zobrazit všechny podrobnosti událostí_ in Google's Czech, which Settings quotes), and with nobody
     else to change; the lesser right, _Provádět změny událostí_, would do as well (tried);
   - in its settings, _Jiná oznámení_ › _Odpovědi na události_ is _Žádná_, or every guest's answer
     comes to `schuzky@` as an e-mail;
   - `schuzky.app@` accepts the sharing through the link in Google's e-mail, and an administrator picks
     the calendar in Settings › _Kalendář spolku_.

   Organisers need no right to it: the app makes every change of theirs. **The calendar used before,
   _Schůzky_, stays shared** until the retention has stripped the last meeting confirmed into it, 12
   months after that meeting ended: the app changes, cancels and strips its events there.

7. A mailbox `schuzky@vednemesicnik.cz` with its own `SCRIPT__Mail__Send` deployment that may write
   outside the domain and remembers an idempotency key for 3 days
   (vednemesicnik/SCRIPT\_\_Mail\_\_Send#64); its address and secret in `fly secrets` as
   `SCHUZKY_GAS_MAIL_SEND_URL` and `SCHUZKY_GAS_MAIL_SEND_SECRET`. The app names the sender itself,
   _Schůzky Vedneměsíčník_. The account holds the association's calendar too (item 6), so deleting
   it would take the meetings' events with it.
