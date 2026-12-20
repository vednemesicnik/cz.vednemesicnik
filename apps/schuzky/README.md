# Schůzky

_Schůzky._ — the association's app for agreeing on meeting dates, like Doodle, on
`schuzky.vednemesicnik.cz`. An organiser proposes dates, the invited vote _Můžu_, _Když to bude
nutné_ or _Nemůžu_, and the chosen date becomes an event in Google Calendar.

The interface is Czech, because the people using it are. The code is English.

**Status: released as `schuzky-v1.0.0`.** The folder is the workspace package `schuzky`: a
Remix 3 app on `packages/ui` and `packages/server-kit`, built in the epic
[#1303](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1303). A member signs in, sees
their meetings, creates one, votes with their calendar beside the dates and confirms a date into
the association's calendar, and a guest votes through a link; [AGENTS.md](AGENTS.md) says what is
built and has the commands. The screens are
drawn in a design canvas (see [docs/design-project.md](docs/design-project.md)). Its issues carry
the label `schuzky` and sit on the board [Schůzky (6)](https://github.com/orgs/vednemesicnik/projects/6).

## How it works

| Who                                 | How they get in                            | What they do                                               |
| ----------------------------------- | ------------------------------------------ | ---------------------------------------------------------- |
| Members with an `@vednemesicnik.cz` | Google sign-in on the domain               | see all their meetings, vote with their calendar, organise |
| Invited people without such account | a personal link from the invitation e-mail | vote in that one meeting, ask for an account on the domain |

- **Remix 3**, the same stack as Publikace and Žádosti: Node 26 and SQLite.
- **Google Workspace**: sign-in, people and groups from the directory, free/busy from Calendar,
  and the final event in the association's shared calendar. The app works under its own
  account, `schuzky.app@vednemesicnik.cz`.
- **An account on the domain is encouraged, not required.** Without one everything still works,
  only slower: no calendar beside the dates, no overview, no organising. A quiet prompt next to
  every vote leads to [Žádosti](../zadosti/README.md), the association's app for requesting an account.

The written design: [product](docs/product.md), [architecture](docs/architecture.md),
[security](docs/security.md), [Google Workspace](docs/google-workspace.md) and the
[first review](docs/review-2026-11-23.md).

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association, `external.test` for everybody else.
