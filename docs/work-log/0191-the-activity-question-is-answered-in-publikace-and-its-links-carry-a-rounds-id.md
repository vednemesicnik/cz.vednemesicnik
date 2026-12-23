# 0191. The activity question is answered in Publikace, and its links carry a round's ID

- Date: 2026-12-23
- Issues: #1732, #1591

## Context

Each September everybody in the newsroom is asked whether they are still in it. The sheet's script asks and the
web's page takes the answer (log 0072), but the roster the web follows lives in Publikace (log 0181), so an
answer lands in the sheet and changes nothing. Whoever was accepted in Žádosti is not in the sheet at all. The
script could reach no database, so its links carried a readable address, which every opening of the page wrote
into the log.

## Outcome

- **The page is Publikace's**, `/l/{token}/activity`, without a session or a cookie. The state, the answer and
  the later e-mails are in one place, and `/l/` already keeps its key out of the log and of Sentry.
- **The token is the round's ID, the answer and an HMAC** under a key of its own, `ACTIVITY_LINK_SECRET`. A round
  is one person's, so the link names nobody and can change nobody else. How long an answer holds is
  read from the round, not from the link, so a drop that comes late leaves no dead link behind.
- **Opening writes nothing.** Mail filters open links by themselves; only the button's `POST` changes the state.
- **Two rounds a year**, from 1 March and from 1 September, and nobody has two open.
- **One rule says who is active**, and so is not asked, reminded or dropped: whoever contributed since the
  preparation of the last closed issue began, came to the newsroom within a year, or answered in this round or
  the one before it. It is read before the question and again before every later step.
- **An answer counts by rounds, not by its day.** It spares the next question and no more, so an editor or a
  proofreader who sends no articles answers once a year. `activity_rounds` alone keeps it.
- **`roster_people.came_on` is the last adding, return or acceptance.** It is written from the first
  release, before the page is turned on, so that September 2027 can look a year back.
- **The round keeps the first day whose contribution counts** (`contributions_since`), because reopening an issue
  clears when it was closed. An issue closed, reopened or removed during the round moves it for nobody.
- **An answer has no editor.** `changed_by` is empty after a person's own leaving or return, as it is once the
  editor who changed a record was erased. Staying leaves the person's record alone, so an editor's open form
  still saves.

## What follows

- The part that drops people (#1733) writes the day before as `left_on`, the last whole one in the newsroom. A
  contribution proposes a return only from after that day (log 0186), so with the day of the drop an article sent
  that afternoon would propose nobody.
- `ACTIVITY_LINK_SECRET` may be missing in production while the page is gated, and has to be required by the
  part that turns it on (#1734). A new key makes every link already sent unusable.
- The script and the web's page go on until #1735. Log 0072 describes them.
- [apps/publikace/docs/security.md](../../apps/publikace/docs/security.md) and
  [apps/publikace/docs/architecture.md](../../apps/publikace/docs/architecture.md) describe the current state.

## Turned down

- **One round a year, with every sign counted from a fixed 1 June.** Few people send anything over the summer, so
  September would ask those who wrote for the spring issue.
- **The day the last issue was closed.** Whoever wrote for that very issue would count as inactive.
- **An answer that holds a year from its day.** One of 10 September would still hold on 1 September a year later,
  and the next question would come after a year and a half.
- **The web's page asking Publikace.** Another signed path and another shared secret for one write.
- **A random key kept in the database**, as the newsroom's links have. Whoever read a backup could answer for
  everybody asked.
- **An expiry inside the link.** It would have to guess the day of the drop when the question is sent.
- **A dot between the token's parts.** The router's parameter does not match one, so hyphens part them.
