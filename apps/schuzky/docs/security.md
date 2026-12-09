# Security and privacy

What Schůzky protects, from whom, and how. Read with [architecture.md](architecture.md) and
[google-workspace.md](google-workspace.md). Findings that changed the design are in
[review-2026-11-23.md](review-2026-11-23.md).

## What is worth protecting

| Asset                           | Why it matters                                                          | Where it lives                                                  |
| ------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- |
| Refresh token of `schuzky.app@` | reads free/busy of the whole domain, writes the association's calendar  | database, encrypted (`TOKEN_KEY` in `fly secrets`)              |
| Refresh tokens of organisers    | writes events into a person's own calendar                              | database, encrypted, one per organiser who chose _Můj kalendář_ |
| Guest links                     | each one is a vote in someone's name                                    | only a hash in the database; the link itself only in the e-mail |
| Free/busy of members            | shows when a person is busy; Workspace shares it inside the domain only | never stored; read on demand, cached 10 minutes in memory       |
| Names and addresses of guests   | personal data of people outside the association                         | database, deleted with the meeting (12 months)                  |
| Mail service secret             | sends e-mail from the association's mailbox to any address              | `fly secrets`, signs requests (HMAC)                            |

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    G[Guest browser<br/>personal link]
    U[Domain user browser<br/>Google session]
  end
  subgraph Fly["Fly.io machine"]
    APP[Schůzky app<br/>Remix 3 + SQLite]
  end
  subgraph Google["Google Workspace"]
    OAUTH[Google sign-in<br/>Internal OAuth client]
    CAL[Calendar API]
    DIR["Membership script (GAS, admin@)"]
    MAIL["Meeting notice script → mail service (GAS)"]
  end
  G -- HTTPS, cookie for one meeting --> APP
  U -- HTTPS, session cookie --> APP
  U -- consent --> OAUTH
  APP -- ID token check, hd claim --> OAUTH
  APP -- OAuth token of schuzky.app@ or of the organiser --> CAL
  APP -- signed request --> DIR
  APP -- signed request --> MAIL
```

## Threats and controls

### Guests and their links

- **A link is a bearer credential.** 32 random bytes, base64url, stored only as SHA-256. It is in
  a URL only on the way in (`/m/{key}/i/{token}`), which sets an `HttpOnly; Secure;
  SameSite=Lax` cookie for the path `/m/{key}` and redirects away, so it does not stay in
  history or reach the page's `Referer`.
- **A link opens one meeting as one address.** No overview, no other meeting, no directory search.
- **Forwarded link.** Whoever has it votes as the invitee; the header says whose vote it is
  (`13b`) and the invitation says not to forward it. Accepted risk for a low-stakes vote.
- **Lost link.** _Poslat odkaz znovu_ (`10c`) answers the same for any address, sends only to an
  invited one, at most once per 5 minutes per address and 20 per hour per IP, and revokes the old
  link.
- **Expiry.** End of the confirmed date, or 14 days after cancellation or after the last proposed
  date.

### Domain users

- **Sign-in** through the Internal OAuth client of the Workspace; the server checks the ID token's
  signature, audience, `email_verified` and the `hd` claim against `AUTHORIZED_DOMAIN`. The `hd`
  request parameter is only a hint.
- **Session** 7 days from sign-in, fixed, as in Publikace and Účty (`10a`, decided 5 Dec 2026).
  Activity does not extend it; signing in again is one choice in Google's account chooser. A
  nightly job deletes expired sessions, as in Účty, and the users left with no session, meeting
  or administrator role.
- **A suspended or deleted account keeps its session until it ends**, at most 7 days: it still
  sees its meetings, votes and sees the other invitees' _volno_ and _obsazeno_, which Google would
  no longer show it. Accepted: no directory lookup of every account is worth that week, and
  organising is asked again every 10 minutes (review finding S-03).
- **Who may organise** is a list of groups in Settings (`16a`), checked through
  `SCRIPT__Auth__Group_Membership` at sign-in and then when a page asks, the answer kept in the
  session for 10 minutes, and for 1 minute after a "don't know", which counts as no.
- **Seeing a meeting** requires being its organiser or an invitee. A domain user who is not invited
  sees the title and the organiser's name, nothing else (`10c`).
- **CSRF**: session-backed token on every form, as in Publikace. Guests' forms carry the same,
  bound to the meeting cookie.

### The app as a mailer

Any organiser can make the app send e-mail with their own title and description to any address.
That makes Schůzky a possible phishing relay from the association's mailbox (review finding S-01).

- Title one line, max 120 characters; description plain text, max 1 000 characters, no links
  turned into anchors; both escaped in HTML.
- At most 60 invitees per meeting, 10 meetings created and 300 app e-mails per organiser per day.
- The e-mail names the organiser in the first sentence and sets `Reply-To` to them, so a
  recipient knows who wrote it.
- The meeting notice script accepts only Schůzky's five templates (invitation, reminder, link
  again, cancellation, change of dates) and renders them itself, as Users Notice does; the app sends data, not
  HTML, and the script enforces the per-meeting and per-day limits a second time.

### Calendar data

- **Free/busy only.** The app asks `freeBusy` and never reads events. Nothing from it is stored.
- **Inside the domain only.** The calendar estimate (_volno_, _obsazeno_) is shown to the organiser
  and to invitees on the domain; a guest never sees it (review finding P-04).
- **Events** carry title, description, place, Meet link, invitees and a link back to the meeting.
  Never votes.
- **Organiser tokens** have the scope `calendar.events` only, are encrypted at rest, are deleted
  when the organiser disconnects in Settings or when Google reports them revoked, and are never
  used for anything but the events of that organiser's meetings.

### Directory

- The invitee search offers people on the domain (minus the app accounts) and only the groups on
  the allow-list in Settings (`16a`), so private or technical groups never show. The Groups API
  call is made by the app, so the allow-list is enforced by the app before anything is returned.
- Search needs a session of a user who may organise; a guest never reaches it.

## Personal data

| Data                                                  | Purpose                                     | Kept                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Domain user: e-mail, name (from Google), last sign-in | sign-in, invitee list, Settings             | while they have a session, a meeting or the administrator role; the nightly session sweep deletes the rest (#1301) |
| Guest: e-mail, name                                   | invitation, vote, display to other invitees | 12 months after the meeting ended                                                                                  |
| Votes                                                 | finding a date                              | 12 months after the meeting ended                                                                                  |
| Free/busy                                             | the calendar estimate                       | not stored                                                                                                         |
| Logs                                                  | operations                                  | 30 days, no tokens, no link paths, e-mails masked as in `Toolkit.maskEmail`                                        |

The association is the controller. Guests are told in the invitation footer what is kept and
for how long, with a link to the association's privacy page.

## Secrets

| Secret                                                    | Where                                            |
| --------------------------------------------------------- | ------------------------------------------------ |
| Google OAuth client ID and secret                         | `fly secrets`                                    |
| `TOKEN_KEY` (encrypts refresh tokens)                     | `fly secrets`                                    |
| `SESSION_SECRET`                                          | `fly secrets`                                    |
| Signing keys of the membership and meeting notice scripts | `fly secrets` and the scripts' Script Properties |

Never in git, never in `.env.example` with a value, never in a log line.
