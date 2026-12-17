# Portál

The intranet of Vedneměsíčník, z. s., and its newsroom, on `portal.vednemesicnik.cz`. A person
signs in with their account on the domain, and the groups they are in decide what their
dashboard shows: what waits for them in the association's other apps, and the guides, links and
records of their groups.

The interface is Czech, because the people using it are. The code is English.

**Status: design.** Nothing is built yet; the screens are drawn. The folder is not a workspace
package yet: it holds the written design. Its issues carry the label `portal` and sit on the
board [Portál (9)](https://github.com/orgs/vednemesicnik/projects/9). When code arrives it becomes the package `portal`,
with its own `AGENTS.md`, a CI workflow with `portal-…` jobs and variables prefixed `PORTAL_`,
as Účty has.

The written design: [product](docs/product.md), [architecture](docs/architecture.md) with the
data model in its § What it keeps, and [security](docs/security.md); the screens are drawn in the
canvas the [design project](docs/design-project.md) names.

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association, `external.test` for everybody else.
