# Product

What the portal does, for whom, and the rules every screen follows. How it is built:
[architecture.md](architecture.md).

**Status: draft of 1 Dec 2026**; the package, the sign-in, the groups, the panel, Settings and a placeholder overview are built (#1499, #1500), and the links of the sections and of _Pro všechny_, on their page and on the overview (#1501), and the guides (#1502). The first questions were answered the same day
([Decisions](#decisions)); the task board became an app of its own,
[Úkoly](../../ukoly/docs/product.md), the same day (decision 7). The screens were first drawn on
2 Dec 2026 ([design-project.md](design-project.md)), which settled decisions 8–16; the security
document and the data model on 17 Dec 2026 ([security.md](security.md)), decisions 17–19.

## Purpose

The association and its newsroom work in several places: Publikace for the issues, Účty for the
accounts, Schůzky for the meetings, Google Sheets for the membership applications, the donation
requests and the editorial board, a GitBook site for the guides, Slack for the talk. Each of them
works, and each tells its own people by e-mail what waits for them. What nothing does is show a
person **everything that concerns them, in one place**:

- one person handles every back-office queue of the association today (account requests,
  membership applications, donation confirmations) and learns of each from a different inbox and
  signs in to each separately;
- the editors-in-chief change with the school year, and a new one has to find the guides, the
  links (Publikace, Slack, how to get an account) and what the newsroom has agreed to, in several
  places nobody lists;
- the guides sit on GitBook's free plan, a service the association uses for two pages.

The portal, on `portal.vednemesicnik.cz`, is the association's intranet. A person signs in with
their account on the domain, and **the groups they are in decide what their dashboard shows**:
what waits for them in the other apps, and the guides, links and records of the groups they
belong to. It grows by adding sections and sources, without a new app for each.

## What it is not

- **Not where the work is done.** A card says what waits and links into the app or the sheet
  that owns it. The portal hosts no other app's screens and writes no other app's data.
- **Not a replacement for Publikace.** Publikace stays the newsroom's tool for the issues; the
  portal shows how an issue stands and links there.
- **Not public, except the guides shared out.** Only accounts on the domain sign in and see a
  dashboard. A guide marked as shared can be read by anybody with its link, because most
  writers of the newsroom have no account on the domain (decision 4).

## People

| Who                           | How they get in                                                       | What they see                                                                                                        |
| ----------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Anybody with a link**       | the link to a shared guide, no sign-in                                | that guide, read only                                                                                                |
| **Anybody on the domain**     | Google sign-in, an account on `AUTHORIZED_DOMAIN`                     | the sections of the groups they are in; with none, the links for everybody                                           |
| **Member of the association** | in `vsichni@`                                                         | the association's section: their tasks in Úkoly, what waits for them (a vote, later); keeps the guides and the links |
| **Editor-in-chief**           | in `sefredaktorstvo@`                                                 | the newsroom's section: the issue in progress, recruitment, partnerships, events, guides, links                      |
| **Back-office handler**       | the source decides (an administrator of Účty, the address of a queue) | the queues that wait for them: account requests, membership applications, donation confirmations                     |
| **Administrator**             | a named account in Settings, the first from `INITIAL_ADMIN_EMAIL`     | Settings: which group opens which section, and the administrators (decision 8)                                       |

A person in several groups sees several sections on one dashboard. Technical accounts on the
domain (`publikace.app@`, `web.app@`, `oznameni@`…) can sign in and see only the links for
everybody.

## The dashboard

A dashboard is made of sections, one per group, and a section of cards. A card is one of:

- **Waiting**: from a source that owns the work, how many things wait for this person, since
  when the oldest, and a link to them. No names and no contents.
- **Progress**: how something stands, such as the issue in progress (articles in it, the share
  that is done), with a link into the app.
- **Content the portal keeps**: a guide, a list of links.
- **A link into Drive**: a record the association keeps on Google Drive, such as the media
  partnerships or the events the newsroom attends.

### Sources

**The source decides what a person may see.** The portal asks a source what waits for the
signed-in address, and the source answers by its own rules: Účty counts requests only for one of
its administrators, Schůzky counts the votes of that invitee. The portal never reads another
app's database or sheet (decided 1 Dec 2026).

| Source                         | Owner                                     | Answers                                      | Who sees it           | Exists today                             |
| ------------------------------ | ----------------------------------------- | -------------------------------------------- | --------------------- | ---------------------------------------- |
| Publikace                      | `apps/publikace`                          | the issue in progress, its articles done     | editors-in-chief      | the app, live; the query is new          |
| Editorial-board applications   | the editorial-board sheet's script (#385) | applications waiting for a decision          | editors-in-chief      | the sheet; the query is new              |
| Account requests               | `apps/ucty`                               | requests waiting                             | Účty's administrators | the app, live; the query is new          |
| Membership applications        | the membership sheet's script             | applications not yet decided                 | who decides them      | the sheet, live; the query is new        |
| Donation-confirmation requests | the donation requests' sheet (#1058)      | requests not yet confirmed                   | who handles them      | rows arrive; the workflow waits on #1058 |
| Meeting votes                  | `apps/schuzky`                            | meetings waiting for this invitee's vote     | every invitee         | designed, not built                      |
| Tasks                          | `apps/ukoly`                              | tasks they solve, free tasks on their boards | members of a board    | designed, not built                      |

Each source is its own issue, in the app or the script that owns it, and joins the dashboard when
it can answer.

### Content the portal keeps

- **Guides**, moved from GitBook (`dokumenty.vednemesicnik.cz`): today _Používání obrázků_ and
  _Korektorův tahák_. A guide is either for a group or shared: a shared guide has an address
  anybody can open, which the editors-in-chief send to writers without an account. Members of the
  association write and change the guides in the portal; each change keeps who made it and when.
  The old address `dokumenty.vednemesicnik.cz` leads to the guides here, so the links already
  sent out keep working, and GitBook's site is switched off.
- **Links** per group: Publikace, Slack, how a new editor-in-chief gets an account, and what
  each group adds. Members of the association keep them, as the guides.
- **How long the portal keeps what it records** (decision 17): a guide's history (who changed it,
  when and how; never its text) is kept 3 years from each change and goes with the guide when it
  is deleted; who changed a guide last stays on the guide while it exists. The last answer of a
  source for an address is kept 30 days from when it came, and goes as soon as the source answers
  that nothing waits. A removed link can be restored until the next night.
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
3. the guides moved from GitBook;
4. Publikace's card for the editors-in-chief, the first source.

The other sources follow, one issue each, as their owners can answer.

## Decisions

Decided on 1 Dec 2026 from the questions of the first draft.

1. **Media partnerships and events stay on Google Drive.** The portal links to them and does not
   copy them; a card that counts or lists them needs a script on their sheet, as any sheet source.
2. **Members of the association keep the guides and the links**, in an editor in the portal, not
   in files of the repository. What the association needs done goes on a task board, where a
   member takes a task on; the board is Úkoly (decision 7).
3. **The groups**: `vsichni@` stands for the members of the association, `sefredaktorstvo@` for
   the editors-in-chief. Settings maps each group to its section, so a renamed group needs no
   deploy.
4. **A guide can be shared outside the association.** Most writers have no account on the domain,
   and _Korektorův tahák_ is public today. A shared guide is readable without sign-in at its own
   address; a guide for a group is not.

5. **A task can be taken by more people.** Each of them takes it on alone, and the board shows
   everybody who has.
6. **A shared guide is not indexed.** It is readable by anybody with the link and is never listed
   for search engines: `noindex` on the page and in the `X-Robots-Tag` header.
7. **The task board is an app of its own, [Úkoly](../../ukoly/docs/product.md)** (decided later
   on 1 Dec 2026). It has its own users (every board's group), data, rules and release, and it
   can be built and used before the portal. The portal shows it as a source. Decision 5 and the
   open question of who adds a task and whether it has a deadline are answered there: any member
   of the board, and an optional deadline.

Decided on 2 Dec 2026 while the screens were drawn.

8. **A member of the association keeps the guides and the links of the sections whose groups
   they are in**, plus the links for everybody and the shared guides. Nobody edits what they
   cannot see. The administrator keeps only Settings: the sections, their groups and the
   administrators.
9. **The sources' cards stand above the group sections**, in two bands: what waits for the
   person, and how things stand. A source answers by address, not by group, so its card belongs
   to no section.
10. **A shared guide belongs to no section.** It stands under _Pro všechny_ and every signed-in
    person sees it. Its key is readable (`korektoruv-tahak`) and never changes, and `/shared/{key}`
    uses the same key, so the GitBook addresses redirect simply. A shared guide is therefore in
    effect public and holds nothing that is not.
11. **A guide is written in Markdown** (headings, lists, emphasis, links, tables), up to 40 000
    characters, with a preview that works without script. No uploaded images in the first
    version.
12. **A save never silently overwrites another's**: the one who saved first wins, the other sees
    the guide as it is now and their unsaved text. The history keeps who changed it and when.
13. **A member may delete a guide**, after a confirmation; it goes together with its history.
14. **An unavailable source keeps its place**: the portal keeps the last answer of each source
    for an address (kind, count, time and link, no names) and shows the card as unavailable where
    it stood; with no earlier answer it shows nothing.
15. **When the group service does not answer**, the sources' cards and the links for everybody
    still show, the group sections say they cannot be checked now, and nobody is signed out.
16. **The domain administrator manages the groups.** A person in no group is told to write to
    them at `admin@`.

Decided on 17 Dec 2026 with the security document and the data model (#1498).

17. **The portal keeps who did what for a while, not for ever.** A guide's history records who
    changed it, when and how (edited, shared, unshared, moved), never the text, and each entry is
    kept 3 years, as Úkoly keeps its tasks; the guide's last change stays with the guide. The
    last answer of a source for an address is kept 30 days and dropped when the source answers
    that nothing waits: after a month, a card where it last stood would mislead more than no
    card.
18. **A link in a guide goes to `https:` or `mailto:` only**, and the save refuses any other,
    as it refuses an image (`13e`). Raw HTML is not refused: it shows as the text it is, so
    nothing a member typed disappears unseen
    ([security.md](security.md#what-members-write-the-guides-markdown)).
19. **The groups are asked again every 10 minutes**, as in Publikace and Úkoly, so leaving a
    group or a section's new group takes effect within 10 minutes, not at the next sign-in
    (`20b` said the latter and is corrected).
20. **The section whose members keep the guides and links is marked by an administrator**, with
    a checkbox in the section's dialog (`20b`); checking it moves the mark from the section that
    had it, and it is never taken off otherwise. Nothing marks a section by itself, since the
    first section added may be the editors-in-chief's; while none is marked nobody can change a
    guide or a link, and Settings says so (`20c`). The marked section cannot be removed (#1500).
