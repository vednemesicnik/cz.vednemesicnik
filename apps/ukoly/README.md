# Úkoly

The association's task board, on `ukoly.vednemesicnik.cz`: what Vedneměsíčník, z. s., and its
newsroom need done, who has taken it on, and how far it has got. A task waits in the backlog,
somebody takes it on (one person or several), and the board shows it move from _K řešení_ through
_Rozpracováno_ to _Hotovo_. Something between Trello, GitHub's boards and Jira, with only what the
association needs to track the state of its work.

The interface is Czech, because the people using it are. The code is English.

**Status: design.** Nothing is built yet. The folder is not a workspace package yet: it holds the
written design and the link to its canvas. Its issues carry the label `ukoly` and sit on the board
[Úkoly (3)](https://github.com/orgs/vednemesicnik/projects/3). When code arrives it becomes the
package `ukoly`, with its own `AGENTS.md`, a CI workflow with `ukoly-…` jobs and variables
prefixed `UKOLY_`, as the other Remix apps have. The epic of the first version is #1842.

The written design: [product](docs/product.md), [architecture](docs/architecture.md),
[security](docs/security.md), the [design project](docs/design-project.md) and the
[copy context](docs/copy-context.md).

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association, `external.test` for everybody else.
