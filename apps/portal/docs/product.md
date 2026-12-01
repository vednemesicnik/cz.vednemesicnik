# Product

What the portal does, for whom, and the rules every screen follows. How it is built:
[architecture.md](architecture.md).

**Status: draft of 1 Dec 2026**, nothing designed or built. The open questions are at the end
([Open questions](#open-questions)).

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
- **Not public.** Only accounts on the domain sign in. What has to stay public stays on the web.

## People

| Who                         | How they get in                                                           | What they see                                                                  |
| --------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Anybody on the domain**   | Google sign-in, an account on `AUTHORIZED_DOMAIN`                         | the sections of the groups they are in; with none, the links for everybody     |
| **Member of the association** | in the members' group                                                   | the association's section: what waits for them (a vote, later)                |
| **Editor-in-chief**         | in the editors-in-chief's group                                           | the newsroom's section: the issue in progress, recruitment, partnerships, events, guides, links |
| **Back-office handler**     | the source decides (an administrator of Účty, the address of a queue)     | the queues that wait for them: account requests, membership applications, donation confirmations |
| **Administrator**           | a named account in Settings, the first from `INITIAL_ADMIN_EMAIL`         | Settings: which group sees which section, the links, the guides                 |

A person in several groups sees several sections on one dashboard. Technical accounts on the
domain (`publikace.app@`, `web.app@`, `oznameni@`…) can sign in and see only the links for
everybody.

## The dashboard

A dashboard is made of sections, one per group, and a section of cards. A card is one of:

- **Waiting**: from a source that owns the work, how many things wait for this person, since
  when the oldest, and a link to them. No names and no contents.
- **Progress**: how something stands, such as the issue in progress (articles in it, the share
  that is done), with a link into the app.
- **Content the portal keeps**: a guide, a list of links, a record such as a media partnership
  or an event the newsroom attends.

### Sources

**The source decides what a person may see.** The portal asks a source what waits for the
signed-in address, and the source answers by its own rules: Účty counts requests only for one of
its administrators, Schůzky counts the votes of that invitee. The portal never reads another
app's database or sheet (decided 1 Dec 2026).

| Source                                       | Owner                                    | Answers                                  | Who sees it          | Exists today                              |
| -------------------------------------------- | ---------------------------------------- | ---------------------------------------- | -------------------- | ----------------------------------------- |
| Publikace                                    | `apps/publikace`                         | the issue in progress, its articles done | editors-in-chief     | the app, live; the query is new           |
| Editorial-board applications                 | the editorial-board sheet's script (#385) | applications waiting for a decision      | editors-in-chief     | the sheet; the query is new               |
| Account requests                             | `apps/ucty`                              | requests waiting                         | Účty's administrators | being built; the query is new            |
| Membership applications                      | the membership sheet's script            | applications not yet decided             | who decides them     | the sheet, live; the query is new         |
| Donation-confirmation requests               | the donation requests' sheet (#1058)     | requests not yet confirmed               | who handles them     | rows arrive; the workflow waits on #1058  |
| Meeting votes                                | `apps/schuzky`                           | meetings waiting for this invitee's vote | every invitee        | designed, not built                       |

Each source is its own issue, in the app or the script that owns it, and joins the dashboard when
it can answer.

### Content the portal keeps

- **Guides**, moved from GitBook (`dokumenty.vednemesicnik.cz`): today _Používání obrázků_ and
  _Korektorův tahák_. GitBook's site is switched off once they are here.
- **Links** per group: Publikace, Slack, how a new editor-in-chief gets an account, and what
  each group adds.
- **Media partnerships** and **events** the newsroom attends: kept here only if nothing keeps
  them today (open question 1).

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

## Open questions

1. **Media partnerships and events**: where are they recorded today, if anywhere? If a sheet keeps
   them, the portal shows it as a source; if nothing does, the portal keeps them.
2. **Who keeps the guides and the links**, and how often they change. Editors-in-chief editing
   them need an editor in the app, not files in the repository.
3. **Which Google groups** stand for the members of the association and for the editors-in-chief,
   and whether they exist.
4. **Links to the guides from outside**: _Korektorův tahák_ is public on GitBook today. Behind a
   sign-in it is open to proofreaders on the domain only; does anybody without an account need it?
