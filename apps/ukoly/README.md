# Úkoly

The association's task board, on `ukoly.vednemesicnik.cz`: what Vedneměsíčník, z. s., and its
newsroom need done, who has taken it on, and how far it has got. A task waits in the backlog,
somebody takes it on (one person or several), and the board shows it move from _K řešení_ through
_Rozpracováno_ to _Hotovo_. Something between Trello, GitHub's boards and Jira, with only what the
association needs to track the state of its work.

The interface is Czech, because the people using it are. The code is English. The manual is at
`/manual`.

**Status: being built for `ukoly-v1.0.0`.** The folder is the workspace package `ukoly`: a Remix 3
app on `packages/ui` and `packages/server-kit`, behind its release gate. The host serves it on
`ukoly.vednemesicnik.cz`, where it answers 503 until its secrets are set and 404 until the first
version. Its epic is
[#1842](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1842); its issues carry the label
`ukoly` and sit on the board [Úkoly (3)](https://github.com/orgs/vednemesicnik/projects/3). How to
work on it is in [AGENTS.md](AGENTS.md).

The written design: [product](docs/product.md), [architecture](docs/architecture.md),
[security](docs/security.md), the [design project](docs/design-project.md) and the
[copy context](docs/copy-context.md).

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association, `external.test` for everybody else.
