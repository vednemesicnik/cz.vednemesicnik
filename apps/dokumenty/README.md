# Dokumenty

The association's texts: guides, licence texts, the public statutes and the like. They are
written in Markdown and readable by the newsroom, by the association, or by anybody with the
address, without Google Drive's sharing. Files are not its business: Drive keeps them.

**Status: deferred** (#1546, decided 18 Dec 2026). Whether Dokumenty is built, and in what shape,
is decided later. Until then the two guides the newsroom sends to writers (_Korektorův tahák_,
_Používání obrázků_) stay on GitBook at `dokumenty.vednemesicnik.cz`.

## What is parked here

Portál built the guides (#1502, PR #1533) before it was decided that the association's texts get
an app of their own. #1547 moved them out of Portál and parked them here, so #1546 starts from
working code rather than from nothing:

- `from-portal/`: the guides' code at its Portál paths. That covers the store
  (`app/data/guides.server.ts`), the routes' actions and pages (`app/actions/guides/`), the
  overview's list (`app/actions/overview-guides.tsx`), the Markdown chain (`app/domain/markdown/`,
  `app/ui/guide-body/`) and their tests. `db/migrations/20261219120000_guides/` is a copy of the
  schema as Portál first created it. Portál's later migration keyed its rows by CUIDs, as every
  Remix app's rows are.
- `packages/ui` keeps the shared parts the parked code draws with, unused by any app until then:
  `Prose` and `ProseTable` (`public/prose/`, `public/prose-table/`) and the `badge` of
  `LinkListItem`.
- `docs/from-portal.md`: what Portál's written design said of the guides, and what #1503 found
  about a page without script before it was closed.

**This folder is not a workspace package.** It has no `package.json`, so nothing installs, builds,
lints, formats or tests it, and Biome leaves it out. The code imports Portál's modules
(`routes.ts`, the layout, the sign-in, `keeper.server.ts`, `membership.ts`) by paths that no longer
resolve. When #1546 is taken up, it becomes the package `dokumenty` on `packages/ui` and
`packages/server-kit`, as Portál is. Its code is then rewired to its own routes and sign-in, and
the Markdown packages it used are added again with exact versions:

| Package                         | Version |
| ------------------------------- | ------- |
| `hast-util-sanitize`            | 5.0.2   |
| `hast-util-to-jsx-runtime`      | 2.3.7   |
| `mdast-util-from-markdown`      | 2.1.0   |
| `mdast-util-gfm-table`          | 2.0.1   |
| `mdast-util-to-hast`            | 13.2.2  |
| `micromark-extension-gfm-table` | 2.1.2   |

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association and `external.test` for everybody else.
