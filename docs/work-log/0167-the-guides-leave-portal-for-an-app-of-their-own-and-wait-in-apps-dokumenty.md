# 0167. The guides leave Portál for an app of their own, and wait in `apps/dokumenty`

- Date: 2026-12-18
- Issues: #1547, #1546, #1497

## Context

Portál (`apps/portal`) built the association's guides (#1502): Markdown kept per section, written
by members of the association, rendered through an allow-list ([0159](0159-portal-renders-members-markdown-through-an-allow-list-on-the-tree-and-its-history-keeps-no-text.md),
[0164](0164-portals-guide-form-works-without-script-and-a-refused-save-hands-back-the-text.md)).
Its shared address without a session (#1503) was being planned when the question changed. The
association's texts are more than the newsroom's two guides on GitBook. Licence texts, the
public statutes and leaflets are texts too, and each of them is for the newsroom, for the
association, or for anybody. Files stay on Google Drive and never become such a text.

Moving only the guides into an app of their own was weighed first and refuted. The guides hang
on Portál's sections, its keeper rule (`keeper.server.ts`, the `keeps_content` mark) and its
Settings, so an app holding them would duplicate all three. What passed is a different app:
Dokumenty, with its own administrators, its own audiences and any Markdown text. Portál would
later name a few of its documents as important for a group. Neither app is deployed: Portál
waits on #1507 and #1508, so no production database holds a guide.

## Outcome

The guides are not Portál's. Portál shows what waits in other apps and its sections' links, and
no path of it but the sign-in answers without a session. Dokumenty (#1546) is deferred: whether
and in what shape it is built is decided later, and the guides stay on GitBook until then.

The guides' code, tests and schema are parked in `apps/dokumenty/from-portal/`, and the design
Portál wrote for them in `apps/dokumenty/docs/from-portal.md`. The folder is not a workspace
package: nothing installs, builds, lints or tests it, and Biome leaves it out. It has a release
style in `scripts/release-version.ts`, as `apps/ukoly` does, and is never tagged. Portál's
migration `20261221120000_drop_guides` drops `guides` and `guide_events`. The six Markdown
packages left Portál's `package.json`, and its form limit fell from 1 MB to 64 KiB, the size of a
link's form.

## What follows

- #1546 starts from the parked code and design, as a package on `packages/ui` and
  `packages/server-kit`. Its sign-in, its routes and its own rule of who writes what replace
  Portál's sections and keeper.
- The #1503 finding goes with it: a page without script on the Remix apps needs
  `style-src 'nonce-…'` through Remix's `csp()`, and the shared `Document` an option without
  its script. Both are written in `apps/dokumenty/docs/from-portal.md`.
- Portál's important documents for a group wait for Dokumenty and are not drawn.
- Portál's written design states the present: [product.md](../../apps/portal/docs/product.md)
  keeps decisions 4, 6, 10, 11, 13 and 18 as lines pointing at the parked design. Decision 12 now
  speaks of the links, and decision 17 keeps its part on the sources' answers while its part on
  the guides' history moved with the guides.
- The canvas pages 12–14 are left as they are and marked as Dokumenty's starting point
  ([design-project.md](../../apps/portal/docs/design-project.md)).

## Turned down

- **Moving only the guides into an app while Portál keeps the sections.** It needs a second
  Settings and a second keeper rule for the same groups, and two apps to change for one rule.
- **A second host for Portál's shared path.** It keeps the guides inside Portál and adds a door
  without a session to an intranet that otherwise has none.
- **Deleting the guides' code without parking it.** #1502 and the #1503 plan are working,
  reviewed code and design. Rebuilding them from the history is slower than reading a folder.
- **Keeping the tables until a contract release.** The usual expand-then-contract split protects
  a production database that reads the tables, and Portál has none.
