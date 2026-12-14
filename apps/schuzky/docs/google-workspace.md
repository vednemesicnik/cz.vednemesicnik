# Google Workspace, Google APIs and Apps Script

What Schůzky needs from Google, what Google allows, and what has to be checked in the Admin
console before anything is built. Researched 23 Nov 2026 from Google's documentation; a fact
marked _inferred_ was not stated by Google and must be tried in our tenant. The association runs
**Google Workspace for Nonprofits**.

## Summary

| Need                                 | Works?                           | How                                                                               | Check first                                                                                                                                                                           |
| ------------------------------------ | -------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in for domain users             | yes                              | OAuth client of type **Internal**                                                 | the client lives in a Cloud project owned by the organisation                                                                                                                         |
| Guests sign in                       | no, and not needed               | an Internal client refuses anyone outside the org (`org_internal`)                | —                                                                                                                                                                                     |
| Free/busy of domain users            | **yes, if the domain shares it** | `freeBusy.query` as `schuzky.app@`                                                | Admin › Calendar › Sharing › internal default is not _No sharing_                                                                                                                     |
| Search people                        | yes                              | People API `searchDirectoryPeople`, scope `directory.readonly`, as `schuzky.app@` | Admin › Directory › Contact sharing is on                                                                                                                                             |
| Search groups and expand members     | **probably**                     | Cloud Identity Groups API, `cloud-identity.groups.readonly`, as `schuzky.app@`    | _test_ (#1298, after the core is built on fakes): does a non-admin `groups.search` see every allowed group, and list each one's members, nested groups and external members included? |
| Who may organise (group membership)  | yes                              | existing `SCRIPT__Auth__Group_Membership` (admin@)                                | add the organiser groups to its `allowedGroups`                                                                                                                                       |
| Event in the association's calendar  | yes                              | `events.insert` as `schuzky.app@`, `sendUpdates=all`                              | `schuzky.app@` has _Make changes to events_ on it                                                                                                                                     |
| Invitations to external guests       | yes                              | Google sends them with `sendUpdates=all`                                          | the external-invitation setting only warns users, it does not block                                                                                                                   |
| Google Meet link                     | yes                              | `conferenceData.createRequest`, `conferenceDataVersion=1`                         | _test_ on the shared calendar: `allowedConferenceSolutionTypes` has `hangoutsMeet`                                                                                                    |
| App e-mails (invitations, reminders) | yes                              | `SCRIPT__Mail__Send` under the new `schuzky@`, called by the app                  | the mailbox and its mail service exist                                                                                                                                                |

## Sign-in

- An **Internal** OAuth client needs no Google verification, even for sensitive scopes such as
  `calendar.events`, has no 100-user cap and shows no unverified-app screen. Only users of the
  organisation can use it. ([1](https://support.google.com/cloud/answer/13464323),
  [2](https://support.google.com/cloud/answer/15549945))
- The `hd` request parameter is a hint. The server checks the `hd` claim of the verified ID
  token; no claim means not a Workspace account. ([3](https://developers.google.com/identity/openid-connect/openid-connect))
- The admin can still mark the app Trusted, Limited or Blocked in API controls; mark it
  **Trusted**. ([4](https://support.google.com/a/answer/13152743))

## Free/busy

- `freeBusy.query` returns busy intervals for every calendar the caller may see at least as
  free/busy. ([5](https://developers.google.com/workspace/calendar/api/concepts/sharing))
- What a colleague may see is the domain default in **Admin console › Calendar › Sharing
  settings › Internal sharing options for primary calendars**: _No sharing_, _Only free/busy
  information_ or _Share all information_. A user can override it for their own calendar. With
  _No sharing_ the calendar estimate disappears for everybody who did not share by hand.
  ([6](https://knowledge.workspace.google.com/admin/calendar/set-google-calendar-sharing-options))
- At most **50 calendars per query**; a meeting may have up to 60 invitees, so the app splits the
  query. A calendar the caller cannot see comes back with an error for that calendar only
  (`notFound`, _inferred_ for unshared calendars), and the app shows that person as _nevíme_. The
  address of a group is expanded instead: the answer lists its members under `groups` and their
  busy times beside the calendars asked for, 50 of them at most (`calendarExpansionMax`). The app
  asks about people only, but a group's address may be saved as a person while
  the directory does not answer, so the adapter leaves out `groups` and every calendar it did not
  ask for (#1300). Such an address is _nevíme_.
  ([7](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query))
- Quota: 600 requests per minute per user and project. The app asks for whole
  months and caches each for 10 minutes, so drawing a page again costs none of it.
  ([8](https://developers.google.com/workspace/calendar/api/guides/quota))

## Directory

Three APIs, three different permission models:

| API                                | Non-admin can                                                     | Groups | Used for                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| People API `searchDirectoryPeople` | yes, with Contact sharing on                                      | no     | the people in the invitee search ([9](https://developers.google.com/people/api/rest/v1/people/listDirectoryPeople))                                    |
| Cloud Identity Groups API          | read groups and memberships by default, subject to group settings | yes    | groups in the invitee search, expanding a group ([10](https://docs.cloud.google.com/identity/docs/concepts/auth))                                      |
| Admin SDK Directory API            | users in the public view only; groups need admin rights           | yes    | membership checks, through the membership script under `admin@` ([11](https://developers.google.com/workspace/admin/directory/v1/guides/manage-users)) |

- Groups may hold **external addresses** when the org policy allows it; they come back as
  members with their e-mail (_inferred_). ([12](https://knowledge.workspace.google.com/admin/groups/set-organization-wide-policies-for-using-groups))
- **If the Cloud Identity test fails**, groups are searched and expanded by a script under
  `admin@`, as the estate already does its admin-only lookups (decided 5 Dec 2026). A **custom
  admin role** with read-only Users and Groups privileges on `schuzky.app@`
  ([13](https://knowledge.workspace.google.com/admin/users/create-edit-and-delete-custom-admin-roles))
  was turned down: it would make the app account an administrator, which the estate avoids
  (log 0037: an app identity is neither a mailbox nor an admin).

## Calendar events

- `events.insert` takes `calendar.events`; `sendUpdates=all` e-mails every guest, external ones
  too. ([14](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert))
- **In the association's calendar** the calendar itself is the organiser and `schuzky.app@` the
  creator (_inferred_). The meeting's organiser is a guest of the event and, without edit rights on
  the calendar, changes it only through Schůzky.
- **Who sees the guests' answers**: whoever manages that calendar and, by Google's guides, the
  guests, since an answer is passed on to every guest's copy and `guestsCanSeeOtherGuests` is true
  unless the event says otherwise. An event of a meeting that had an open link says otherwise.
  The Android help adds that the guest list is hidden above 50 guests. What an invited organiser
  sees is to be checked with the real calendar (#1300).
  ([23](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events),
  [24](https://support.google.com/calendar/answer/37161))
- A service account without domain-wide delegation **cannot add attendees**; that, and the reach
  of delegation over every user's data, is why the app uses a real account, not a service
  account. ([15](https://knowledge.workspace.google.com/admin/apps/control-api-access-with-domain-wide-delegation))
- **The app chooses the event's `id`** and saves it before `events.insert`: base32hex (`a–v`,
  `0–9`), 5 to 1024 characters, unique in the calendar, and a second insert under it is refused
  with 409, deleted events included. That is the retry key after a lost answer: the app reads the
  id with `events.get` before it inserts again. ([14](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert))
- **`events.delete` with `sendUpdates=all`** e-mails the cancellation to every guest and takes the same
  scope; a success has no body. A deleted event answers 410, and Google does not say who deleted it
  nor whether the guests were told. A 404 may also mean that the app lost access to the calendar, so
  it counts as a failure. ([20](https://developers.google.com/workspace/calendar/api/v3/reference/events/delete))
- **`events.patch` with `sendUpdates=all`** changes only the fields it carries, so the guests and Meet
  stay, and e-mails the change to every guest under the same scope. With `If-Match` and the event's
  `etag`, Google answers 412 when the event has changed since. The guide names updates and deletes; that
  `patch` obeys it, and what a new time does to the guests' answers, is to be checked with the real
  adapter (#1300). An empty `location` should clear the place. ([21](https://developers.google.com/workspace/calendar/api/guides/version-resources))
- **`extendedProperties.private`** belongs to the event in the calendar it was written to. A name holds
  up to 44 characters and a value up to 1 024; Google drops a longer name and cuts a longer value
  without an error. `patch` leaves the other properties as they are, `update` deletes those it does not
  carry. A change of the texts carries its id there, which is how the app knows it after a
  lost answer. The guide does not say more: that a `patch` stores it, that `events.get` returns it, and that it survives an edit by a
  manager of the calendar is to be checked with the real adapter (#1300).
  ([22](https://developers.google.com/workspace/calendar/api/guides/extended-properties))
- Meet: `conferenceData.createRequest` with a unique `requestId` and `conferenceDataVersion=1`;
  creation is asynchronous (`pending` → `success`). Nonprofits include Meet for up to 100–150
  participants (sources differ), without recording.
- Calendar use limits: about 2 000 e-mails to external guests per day and account, stricter and
  unpublished for Nonprofits. Schůzky stays far below. ([16](https://knowledge.workspace.google.com/admin/calendar/avoid-calendar-use-limits))

## Tokens

- **Internal** clients do not get the 7-day refresh-token expiry of External apps in Testing. A
  token still dies when revoked, **after 6 months unused**, when the admin restricts the service,
  or past 100 tokens per account and client. ([17](https://developers.google.com/identity/protocols/oauth2))
- `schuzky.app@` is used every day, so its token stays alive. It is the only token the app keeps.
- `schuzky.app@` takes a seat; Nonprofits is free up to 2 000 users (300 until support raises it).
  ([18](https://knowledge.workspace.google.com/admin/getting-started/editions/google-workspace-for-nonprofits-edition))

## Apps Script

Quotas for a Workspace account ([19](https://developers.google.com/apps-script/guides/services/quotas)):
1 500 e-mail recipients a day (2 000 inside the domain), 50 per message, 6 minutes per run,
100 000 URL fetches a day. Enough for the mail service and the directory scripts.

Calendar and the People and Groups APIs are called **from the app**, not through Apps Script:
better error handling and quotas, and no extra web app to secure. Apps Script keeps what it
already does in the estate: sending from a mailbox and admin-only directory lookups.

## Admin console checklist

1. Cloud project owned by the organisation; OAuth consent screen **Internal**; client marked
   **Trusted** in API controls.
2. Calendar › Sharing: internal default _Only free/busy information_.
3. Directory › Contact sharing on.
4. Groups: confirm the policy on external members and who may view each allowed group's
   members; test `groups.search` and the member list of every allowed group as `schuzky.app@`.
5. A user `schuzky.app@vednemesicnik.cz` with a strong password and 2-step verification by a
   hardware key or the admin's backup codes, no mailbox use.
6. A new calendar of the association (_Schůzky spolku_), shared with the domain to see and with
   `schuzky.app@` to make changes to events; Meet allowed on it.
7. `SCRIPT__Auth__Group_Membership`: the organiser groups in `allowedGroups`.
8. A mailbox `schuzky@vednemesicnik.cz` with its own `SCRIPT__Mail__Send` deployment that may write
   outside the domain and remembers an idempotency key for 3 days
   (vednemesicnik/SCRIPT\_\_Mail\_\_Send#64); its address and secret in `fly secrets` as
   `SCHUZKY_GAS_MAIL_SEND_URL` and `SCHUZKY_GAS_MAIL_SEND_SECRET`. The app names the sender itself,
   _Schůzky Vedneměsíčník_.
