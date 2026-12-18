# The guides as Portál designed them

Portál built the guides (#1502) and planned their shared address (#1503) before the guides left it
for Dokumenty (#1546, #1547, 18 Dec 2026). This file keeps what Portál's written design said of
them, as it stood at `7a90ad12` on `dev`, so #1546 starts from it rather than from nothing. It is a
quotation, not Dokumenty's design: the decisions, sections and links below are Portál's, and
links relative to Portál's `docs/` no longer resolve from here.

## Product decisions

From `apps/portal/docs/product.md` § Decisions.

4. **A guide can be shared outside the association.** Most writers have no account on the domain,
   and _Korektorův tahák_ is public today. A shared guide is readable without sign-in at its own
   address; a guide for a group is not.

6. **A shared guide is not indexed.** It is readable by anybody with the link and is never listed
   for search engines: `noindex` on the page and in the `X-Robots-Tag` header.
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

## Architecture: shared guides and the guides' data

From `apps/portal/docs/architecture.md` § Shared guides and § What it keeps.

### Shared guides

The one part of the portal that answers without a session. A shared guide has an address of its
own, readable by anybody who has it; every other path needs the session.

- **Read only**: the public path renders a guide and nothing else: no form, no dashboard, no list
  of the other guides. Writing a guide needs the session of a member of the association.
- **Not indexed**: the public path answers with `X-Robots-Tag: noindex` and the page carries
  `<meta name="robots" content="noindex">`, so a shared guide reaches only those it was sent to.
- **No session on it**: no session middleware runs on `/shared/`, so it reads and sets no
  cookie; it answers `Cache-Control: no-store`, `Referrer-Policy: same-origin` and a CSP without
  script. Every miss is the same 404. The whole of it is in
  [security.md § The shared path](security.md#the-shared-path).
- **The old address keeps working**: the host answers `dokumenty.vednemesicnik.cz` with a
  permanent redirect to the shared guides, so links sent out while the guides were on GitBook
  still open. GitBook's site and its DNS record go once the redirect stands.

```mermaid
erDiagram
  GUIDE {
    text id PK "a CUID"
    text key "korektoruv-tahak; unique, at most 60, never changed"
    text title "at most 120"
    text body "Markdown, at most 40 000"
    text section_id FK "null: shared at /shared/{key}"
    int version "raised by every save"
    instant created_at
    text updated_by FK "email"
    instant updated_at
  }
  GUIDE_EVENT {
    text id PK "a CUID"
    text guide_id FK "ON DELETE CASCADE"
    text kind "created, imported, edited, shared, unshared, moved"
    text actor_email FK
    instant at
  }
```

- **_Pro všechny_ is no row.** A link with no section is for everybody; a guide with no section
  is shared, so _shared_ is `section_id IS NULL` and nothing else. There is no guide for every
  signed-in person that is not also public (`13a`: a section's group, or _Kdokoli s odkazem_).
- **A save carries the `version` it was made on.** The update is one statement with
  `WHERE version = ?`; no row changed means somebody saved first, and the page shows the guide as
  it is now beside the unsaved text (product decision 12, `13c`). Every save writes a
  `GUIDE_EVENT` in the same transaction: `edited` when the title or the text changed, and
  `shared`, `unshared` or `moved` when the section did; a save that changes nothing writes
  nothing, and `imported` marks a guide brought from GitBook (#1506). The person's unsaved text
  comes back with the refused form only: nothing of it is stored. A link's edit
  and removal carry its `version` the same way, and a move carries the section's order as the
  person saw it: when the link or the order changed meanwhile, nothing is written and the page
  shows the links as they are now.
- **The history keeps no text**: who, when and what kind (`12b`). The guide's own `updated_by`
  and `updated_at` say who changed it last, so the page and the list need no event.
- **Deleting a guide** deletes its row and, by the cascade, its events, in one transaction
  (product decision 13). No tombstone remains, and a key is free again: a new guide under it
  answers at `/shared/{key}` only if it is shared itself, which makes it public by definition
  ([security.md](security.md#the-shared-path)).

## Security: what members write and the shared path

From `apps/portal/docs/security.md`.

### What members write: the guides' Markdown

A guide's body is Markdown that members write and that is rendered as HTML for others, the
shared ones for anybody. It is the portal's one place where text from a person becomes markup,
so it is held twice: when it is saved and when it is rendered.

**The renderer** is a chain of the syntax-tree utilities, not a whole Markdown library:

1. `mdast-util-from-markdown` parses CommonMark into a tree, with one extension only: GFM tables
   (`micromark-extension-gfm-table`, `mdast-util-gfm-table`). No footnotes, task lists,
   strikethrough or bare-address links: what the subset leaves out stays text.
2. `mdast-util-to-hast` turns it into an HTML tree, without `allowDangerousHtml`. Before it, the
   portal's own step turns every raw-HTML node into a text node, so `<b>` shows as the four
   characters it is and nothing a member typed disappears unseen; an image becomes its alt text;
   a heading is clamped to `h2`–`h4`: `#` and `##` are `h2`, since the page's `h1` is the title,
   `###` is `h3`, and deeper is `h4`, so the syntax help's `##` and `###` (`13a`) are the two levels
   the reading text styles.
3. `hast-util-sanitize` with the portal's own schema, **an allow-list**: what it does not name is
   dropped. It names:
   - the elements `p`, `h2`, `h3`, `h4`, `strong`, `em`, `ul`, `ol`, `li`, `a`, `table`,
     `thead`, `tbody`, `tr`, `th`, `td`, `blockquote`, `code`, `pre`, `hr`, `br`;
   - the attributes `href` on `a`, only with the protocol `https` or `mailto`; `align` on `th`
     and `td`, only `left`, `center` or `right`; `start` on `ol`;
   - nothing else: no `id`, `class`, `style`, `on…`, no `img`, `iframe`, `script`, `form`,
     `input`, no `data:` or `javascript:`.
4. After the allow-list the portal's own step walks the tree once more:
   - **it keeps a link only when its `href` begins with `https:` or `mailto:`**, compared
     case-insensitively on the value the sanitiser left, and otherwise unwraps the `a` into its
     text. The sanitiser checks the protocol only of an address that has one, so a relative
     (`/guides/…`), protocol-relative (`//external.test`) or fragment (`#…`) address would pass
     it; this step is what refuses them;
   - it adds its own, fixed values: `rel="noopener noreferrer"` on every link, and the
     design system's table frame around a table (`ProseTable` from `packages/ui`, a focusable
     region named _Tabulka_) so a wide one scrolls in its own frame (`12d`), with the keyboard
     too.

   Nothing a member wrote reaches an attribute that neither the allow-list nor this step
   checked.

5. `hast-util-to-jsx-runtime` turns the tree into Remix elements through its `jsx` runtime
   (`elementAttributeNameCase: 'html'`). **The page never sets HTML from a string**: Remix's
   `unsafeHTML` is not used anywhere in the portal, so every text node is escaped by Remix as any
   other text is.

The allow-list runs on the tree the parser made, and the tree goes to the page as elements, so
nothing is serialised and parsed a second time, where a sanitiser and a browser could read the
same string differently. A library that renders a string (`markdown-it`, `marked`) would need a
second sanitiser to parse its output again; DOMPurify needs a DOM, which the server has not.

The six packages come from one collective (unified's `syntax-tree` and `micromark`), are plain
ESM with no install scripts, and are added with exact versions
([.agents/rules/package-versions/RULE.md](../../../.agents/rules/package-versions/RULE.md)) by
the issue that first renders a guide (#1502).

**Before any of it**, Portál reads no form over 1 MB (`readForm()`,
`app/middleware/form-data.server.ts`): a guide of 40 000 characters takes at most about 480 KB
URL-encoded, and a request over the limit is answered 413 before anything reads it.

**When a guide is saved**, the server refuses a body the form can explain, before it is stored
(`13e`):

- a title over 120 or a body over 40 000 characters, counted before anything is parsed;
- an image (`![…](…)`): no images in the first version (product decision 11);
- a link whose address is neither `https:` nor `mailto:`;
- a tree nested deeper than 32 levels (lists in quotes in lists…). The parser keeps its own
  stack and works through a deep body without recursing; the utilities after it recurse, so the
  depth is checked on the parsed tree before they run, at save and at every render.

Raw HTML is not refused: it shows as text, so the author sees in the preview what they typed.

**Only the Markdown is stored**, and a guide is rendered on every read. A tighter allow-list
therefore applies to every guide at once, and nothing rendered by an older version lingers in the
database. A guide is a few kilobytes; rendering it costs less than the request around it.

**The preview** (`13a`) is a `POST` of the form under the same session, rights, CSRF and caps as
a save; it stores nothing and renders through the same chain, so the preview shows exactly what
readers will see.

**Tests** in the issue that builds it render hostile bodies and check the output: a `<script>`, an
`<img onerror>`, an `<a href="javascript:…">`, a Markdown link to `javascript:`, `data:`, an
entity-encoded `java&#115;cript:` and one with leading whitespace, links to `/guides/…`,
`//external.test` and `#…`, raw HTML attributes, a heading with an `id`, a 40 000-character
nesting, and a table cell with markup.

### The shared path

`/shared/{key}` is the one path that answers without a session (product decisions 4, 6, 10;
`14a`–`14c`).

- **Read only, `GET` and `HEAD`.** Any other method answers 405. The path sits beside the
  sign-in in the portal's list of sessionless paths, Publikace's `skipWithoutSession` pattern: no
  session middleware runs on it, so it reads no cookie, sets none, and has no CSRF to need.
- **It shows the guide and nothing else**: the title, the rendered body and the day of the last
  change. No name of who changed it, no section, no history, no panel, no list of other guides,
  no form and no link into the portal (`14a`). A member's link inside the body is the only way
  out, and it is the member's own `https:` or `mailto:` link.
- **No other guide is reachable from it.** The page carries no list and no navigation, and a
  guide's links to `/guides/…` are relative addresses, which the save refuses and the render
  unwraps into text; an `https:`
  link to another portal page needs a session.
- **One answer for every miss.** A guide that is not shared, was shared and no longer is, was
  deleted, or never existed answers the same 404 page (`14c`), so the path does not tell a
  guessed key of a section's guide from nothing.
- **Not indexed** (product decision 6): every answer of the path, the 404 included, carries
  `X-Robots-Tag: noindex`, and the page `<meta name="robots" content="noindex">`.
- **Kept nowhere**: `Cache-Control: no-store`, so unsharing or deleting takes effect at the next
  request, in a browser and in any cache in between. `Referrer-Policy: same-origin`.
- **No script**: the path answers with
  `Content-Security-Policy: default-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
  The page needs none, so this costs nothing, and it is a second line behind the allow-list.
- **A key is readable and never changes** (product decision 10): lower-case letters, digits and
  single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), at most 60 characters, never `new` (the address of
  the form of a new guide), set when the guide is
  created and locked after (`13a`), so the addresses already sent out and the redirect from
  `dokumenty.vednemesicnik.cz` keep working. It is not a secret: it can be guessed, and it is in
  the log. A shared guide is therefore **in effect public**, and the form's _Kdokoli s odkazem_
  says so before the member saves (`13a`): write only what may be public.
- **A deleted key can be used again.** The portal keeps no tombstone (product decision 13). A
  new guide under an old key answers at `/shared/{key}` only if it is shared itself, and a shared
  guide is public by definition, so an old link reaches nothing that is not.

## What #1503 found before it was closed

The CSP of § The shared path above cannot hold as written. `default-src 'self'` with no
`style-src` blocks the components' styles, because Remix writes each `css()` mix as an inline
`<style data-rmx-style>` tag in the head. A page without script on the Remix apps needs
`style-src 'self' 'nonce-…'`, set through Remix's `csp()` middleware, which puts the request's
nonce on those tags; `script-src 'none'` stays. The shared `Document` of `packages/ui` always
writes an import map, module preloads and an entry script, so a page without script needs an
option there that leaves them out. The plan drafted for #1503 is in #1546 § The public path, as
drafted for #1503.
