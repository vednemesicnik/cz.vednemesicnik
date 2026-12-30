# Product

What the portal does, for whom, and the rules every screen follows. How it is built:
[architecture.md](architecture.md).

**Status: describes `portal-v1.0.0`**, drafted on 1 Dec 2026; the package, the sign-in, the groups, the panel, Settings and a placeholder overview are built (#1499, #1500), and the links of the sections and of _Pro všechny_, on their page and on the overview (#1501), and the dashboard's source cards on Portál's side (#1504), Publikace answering first (#1505), then what waits in it for the editors-in-chief and the proofreaders (#1573), and Žádosti (#1567), Schůzky (#1568) and Úkoly (#1853). The guides, built in Portál (#1502), left it on 18 Dec 2026 for an app of their own, Dokumenty (#1546, deferred), and are parked in `apps/dokumenty` (#1547). The first questions were answered the same day
([Decisions](#decisions)); the task board became an app of its own,
[Úkoly](../../ukoly/docs/product.md), the same day (decision 7). The screens were first drawn on
2 Dec 2026 ([design-project.md](design-project.md)), which settled decisions 8–16; the security
document and the data model on 17 Dec 2026 ([security.md](security.md)), decisions 17–19.

## Purpose

The association and its newsroom work in several places: Publikace for the issues, Žádosti for the
accounts and the donation confirmations, Schůzky for the meetings, Google Sheets for the membership
applications and the editorial board, a GitBook site for the guides, Slack for the talk. Each of them
works, and each tells its own people by e-mail what waits for them. What nothing does is show a
person **everything that concerns them, in one place**:

- one person handles every back-office queue of the association today (account requests,
  membership applications, donation confirmations) and learns of each from a different inbox and
  signs in to each separately;
- the editors-in-chief change with the school year, and a new one has to find the links
  (Publikace, Slack, how to get an account, the guides on GitBook) and what the newsroom has agreed
  to, in several places nobody lists.

The portal, on `portal.vednemesicnik.cz`, is the association's intranet. A person signs in with
their account on the domain, and **the groups they are in decide what their dashboard shows**:
what waits for them in the other apps, and the links and records of the groups they belong to.
The association's texts, the guides among them, are not the portal's: they wait for an app of
their own, Dokumenty (#1546), and stay on GitBook until it exists. It grows by adding sections and sources, without a new app for each.

## What it is not

- **Not where the work is done.** A card says what waits and links into the app or the sheet
  that owns it. The portal hosts no other app's screens and writes no other app's data.
- **Not a replacement for Publikace.** Publikace stays the newsroom's tool for the issues; the
  portal shows how an issue stands and links there.
- **Not public.** Only accounts on the domain sign in and see a dashboard; no path but the
  sign-in and the manual at `/manual` answers without a session.
- **Not where texts are written.** Guides and the association's other texts belong to Dokumenty
  (#1546); the portal links to them.

## People

| Who                           | How they get in                                                                              | What they see                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Anybody on the domain**     | Google sign-in, an account on `AUTHORIZED_DOMAIN`                                            | the sections of the groups they are in; with none, the links for everybody                                              |
| **Member of the association** | in `vsichni@`                                                                                | the association's section: their tasks in Úkoly, what waits for them (a vote); keeps the links                          |
| **Editor-in-chief**           | in `sefredaktorstvo@`                                                                        | the newsroom's section: the issue in progress and what waits in _Ke kontrole_, recruitment, partnerships, events, links |
| **Proofreader**               | Publikace decides: the address in its Nastavení › Korektura (`korektura@`) or a member of it | the articles waiting to be taken for proofreading in Publikace                                                          |
| **Back-office handler**       | the source decides (whoever decides a kind of request in Žádosti, the address of a queue)    | the queues that wait for them: account requests, membership applications, donation confirmations                        |
| **Administrator**             | a named account in Settings, the first from `INITIAL_ADMIN_EMAIL`                            | Settings: which group opens which section, and the administrators (decision 8)                                          |

A person in several groups sees several sections on one dashboard. Technical accounts on the
domain (`publikace.app@`, `web.app@`, `oznameni@`…) can sign in and see only the links for
everybody.

## The dashboard

A dashboard is made of sections, one per group, and a section of cards. A card is one of:

- **Waiting**: from a source that owns the work, how many things wait for this person, since
  when the oldest, and a link to them. No names and no contents.
- **Progress**: how something stands, such as the issue in progress (articles in it, the share
  that is done), with a link into the app.
- **Content the portal keeps**: a list of links.
- **A link into Drive**: a record the association keeps on Google Drive, such as the media
  partnerships or the events the newsroom attends.

### Sources

**The source decides what a person may see.** The portal asks a source what waits for the
signed-in address, and the source answers by its own rules: Žádosti counts each kind of request only for
those who decide it, Schůzky counts the meetings waiting for that person's vote or, for an
organiser, a date to pick. The portal never reads another app's database or sheet (decided 1 Dec
2026).

| Source                         | Owner            | Answers                                                                                                                  | Who sees it                                        | Exists today                                   |
| ------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | ---------------------------------------------- |
| Publikace                      | `apps/publikace` | the issue in progress, its articles done; what waits in _Ke kontrole_; the articles waiting to be taken for proofreading | editors-in-chief; proofreaders (the last)          | the app, live; answers (#1505, #1573)          |
| Account requests               | `apps/zadosti`   | requests waiting                                                                                                         | Žádosti's administrators                           | the app, live; answers (#1567)                 |
| Membership applications        | `apps/zadosti`   | applications waiting                                                                                                     | the leadership's Google group set in Žádosti       | the app; answers once the group is set (#1803) |
| Donation-confirmation requests | `apps/zadosti`   | requests waiting                                                                                                         | the donations' Google group set in Žádosti         | the app; answers once the group is set (#1587) |
| Enrolments to the newsroom     | `apps/zadosti`   | enrolments waiting                                                                                                       | the editors-in-chief's Google group set in Žádosti | the app; answers once the group is set (#1592) |
| Meeting votes                  | `apps/schuzky`   | meetings waiting for a vote or a date to pick                                                                            | anybody Schůzky knows                              | the app, live; answers (#1568)                 |
| Tasks                          | `apps/ukoly`     | tasks they solve, free tasks on their boards                                                                             | members of a board                                 | the app, live; answers (#1853)                 |

Each source is its own issue, in the app or the script that owns it, and joins the dashboard when
it can answer.

### Content the portal keeps

- **Links** per group: Publikace, Slack, the guides on GitBook, how a new editor-in-chief gets an
  account, and what each group adds. Members of the association keep them.
- **How long the portal keeps what it records** (decision 17): the last answer of a source for an
  address is kept 30 days from when it came, and goes as soon as the source answers that nothing
  waits. A removed link can be restored until the next night; who changed a link last stays on the
  link while it exists. The changes of Settings are kept for good (decision 21).
- **Media partnerships** and **events** the newsroom attends stay on Google Drive, where they are
  kept today. The newsroom's section links to them; an overview card follows once a script on
  that sheet can answer, as the other sheet sources.

## Rules every screen follows

- **Each person sees only what concerns them.** Groups decide the portal's own sections; each
  source decides its own cards.
- **A card counts, it does not show.** No names, no request contents, no personal data of
  applicants or donors pass through the portal or its database.
- **A source that does not answer does not stop the page.** Its card says it is unavailable; the
  rest of the dashboard shows.
- **Every card links to where the work is done**, and the work happens there.
- **Texts carry only the next step.**

## First version

What can stand without waiting for any other app:

1. sign-in, the groups and the sections they open;
2. the links per group;
3. Publikace's card for the editors-in-chief, the first source.

The other sources follow, one issue each, as their owners can answer.

## Decisions

Decided on 1 Dec 2026 from the questions of the first draft.

1. **Media partnerships and events stay on Google Drive.** The portal links to them and does not
   copy them; a card that counts or lists them needs a script on their sheet, as any sheet source.
2. **Members of the association keep the links**, in the portal, not in files of the
   repository. What the association needs done goes on a task board, where a
   member takes a task on; the board is Úkoly (decision 7).
3. **The groups**: `vsichni@` stands for the members of the association, `sefredaktorstvo@` for
   the editors-in-chief. Settings maps each group to its section, so a renamed group needs no
   deploy.
4. Moved to Dokumenty (#1546) with the guides: [apps/dokumenty/docs/from-portal.md](../../dokumenty/docs/from-portal.md).

5. **A task can be taken by more people.** Each of them takes it on alone, and the board shows
   everybody who has.
6. Moved to Dokumenty (#1546) with the guides: [apps/dokumenty/docs/from-portal.md](../../dokumenty/docs/from-portal.md).
7. **The task board is an app of its own, [Úkoly](../../ukoly/docs/product.md)** (decided later
   on 1 Dec 2026). It has its own users (every board's group), data, rules and release, and it
   can be built and used before the portal. The portal shows it as a source. Decision 5 and the
   open question of who adds a task and whether it has a deadline are answered there: any member
   of the board, and an optional deadline.

Decided on 2 Dec 2026 while the screens were drawn.

8. **A member of the association keeps the links of the sections whose groups they are in**,
   plus the links for everybody. Nobody edits what they
   cannot see. The administrator keeps only Settings: the sections, their groups and the
   administrators.
9. **The sources' cards stand above the group sections**, in two groups of cards: what waits for the
   person, and how things stand. A source answers by address, not by group, so its card belongs
   to no section.
10. Moved to Dokumenty (#1546) with the guides: [apps/dokumenty/docs/from-portal.md](../../dokumenty/docs/from-portal.md).
11. Moved to Dokumenty (#1546) with the guides: [apps/dokumenty/docs/from-portal.md](../../dokumenty/docs/from-portal.md).
12. **A save never silently overwrites another's**: the one who saved first wins. A link's edit,
    removal or move made on what somebody changed meanwhile is refused, and the page shows the
    links as they are now.
13. Moved to Dokumenty (#1546) with the guides: [apps/dokumenty/docs/from-portal.md](../../dokumenty/docs/from-portal.md).
14. **An unavailable source keeps its place**: the portal keeps the last answer of each source
    for an address (kind, count, time and link, no names) and shows the card as unavailable where
    it stood; with no earlier answer it shows nothing.
15. **When the group service does not answer**, the sources' cards and the links for everybody
    still show, the group sections say they cannot be checked now, and nobody is signed out.
16. **The domain administrator manages the groups.** A person in no group is told to write to
    them at `admin@`.

Decided on 17 Dec 2026 with the security document and the data model (#1498).

17. **The portal keeps what it records for a while, not for ever**, but for the changes of Settings (decision 21). The last answer of a source
    for an address is kept 30 days and dropped when the source answers that nothing waits: after
    a month, a card where it last stood would mislead more than no card. The guides' history went
    with the guides to Dokumenty (#1546).
18. Moved to Dokumenty (#1546) with the guides: [apps/dokumenty/docs/from-portal.md](../../dokumenty/docs/from-portal.md).
19. **The groups are asked again every 10 minutes at the latest**, as in Publikace and Úkoly, so
    leaving a group or a section's new group takes effect within 10 minutes, not at the next sign-in
    (`20b` said the latter and is corrected). Whoever keeps working never waits for a group the
    script answers about: the next answer is asked in the background from five minutes on.
20. **The section whose members keep the links is marked by an administrator**, with
    a checkbox in the section's dialog (`20b`); checking it moves the mark from the section that
    had it, and it is never taken off otherwise. Nothing marks a section by itself, since the
    first section added may be the editors-in-chief's; while none is marked nobody can change a
    link, and Settings says so (`20c`). The marked section cannot be removed (#1500).

Decided on 30 Dec 2026 (#2046).

21. **Settings remembers its changes.** Who added, renamed, moved or removed a section, gave it another
    group or the mark of decision 20, or added or removed an administrator, and when, is on _Změny
    Nastavení_ (`20e`), a page the last section of Settings leads to. Only an administrator reads it,
    nothing deletes it, and it keeps the name and the group of a section that is long gone; a section older
    than the record has its group there only once somebody changed it. Whoever made a change is kept with it. Žádosti, Úkoly and Fakturace have the same page.
