# Security and privacy

What the portal protects, from whom, and how. Read it with [architecture.md](architecture.md),
whose § What it keeps is the data model this document names.

**Status: draft of 17 Dec 2026**; the package, the sign-in, the groups, the panel, Settings and the overview, the links and the guides are built (#1499–#1502). Where the portal does what Publikace, Účty or
Úkoly does, the control is theirs ([../../publikace/docs/security.md](../../publikace/docs/security.md),
[../../ucty/docs/security.md](../../ucty/docs/security.md),
[../../ukoly/docs/security.md](../../ukoly/docs/security.md)) and is only named here. Two things
are the portal's own: **a path that answers without a session** (`/shared/{key}`) and **text
written by members that is rendered as HTML** (the guides, in Markdown).

## What is worth protecting

| Asset                                                                                             | Why it matters                                                                                     | Where it lives                                                 |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| The guides of a section                                                                           | the association's and the newsroom's internal know-how; only the section's group reads them        | `guides`                                                       |
| The shared guides                                                                                 | public by intent (product decision 10); what matters is that nothing else becomes public with them | `guides` with no section                                       |
| The guides' history                                                                               | who changed a guide and when: the record the members trust                                         | `guide_events`                                                 |
| The links                                                                                         | a link to a Drive folder or a tool tells where the association keeps things                        | `links`                                                        |
| Sessions, administrators, the sections' groups                                                    | decide who reads and changes every section, and who keeps the guides and the links                 | `sessions`, `administrators`, `sections`                       |
| The sources' last answers                                                                         | how many things wait for one person in another app: little, but about a named person               | `source_answers`                                               |
| `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GAS_GROUP_MEMBERSHIP_SECRET`, `SOURCE_SECRET_<SOURCE>` | forge a session, ask about group membership, ask a source what waits for any address               | `.env` locally, `fly secrets` as `PORTAL_<name>` in production |

What the app does **not** hold is part of the design: no Google token, no password, no right in
Workspace, no mail it could send, and no name, title or content from a source. A source answers
counts, a time and a link.

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    MEM["Person on the domain<br/>session cookie"]
    ANON["Anybody with a link<br/>no session"]
  end
  subgraph Host["Fly.io machine, one process"]
    HOST["The host<br/>routes by Host"]
    APP["Portál<br/>createPortal(environment)"]
    DB[("SQLite<br/>on the volume")]
    PUB["Publikace and the other apps<br/>as sources"]
  end
  subgraph Google["Google"]
    OAUTH["Google sign-in"]
    GM["Group-membership script"]
    SHEETS["Sheet scripts<br/>as sources"]
  end
  MEM -- "session cookie, CSRF" --> HOST
  ANON -- "GET /shared/{key} only" --> HOST
  HOST -- "portal.vednemesicnik.cz" --> APP
  APP --> DB
  APP -- "code + PKCE, userinfo" --> OAUTH
  APP -- "address, group, secret" --> GM
  APP -- "HMAC envelope, a secret per source" --> PUB
  APP -- "HMAC envelope, a secret per source" --> SHEETS
```

The portal is the **caller** of every source, never a source itself: nothing outside it asks the
portal anything except a person in a browser.

## Threats and controls

### Signing in

As Úkoly: Google's code flow with `state` and PKCE (S256), userinfo over the back channel,
`email_verified` and `hd` equal to `AUTHORIZED_DOMAIN`, the portal's own Internal OAuth client. A
session lasts 7 days from sign-in, fixed, in the kit's `sessions`; the cookie is `HttpOnly`,
`SameSite=Lax`, `Secure`, host-only on `portal.vednemesicnik.cz` (never `.vednemesicnik.cz`); the
id is rotated at sign-in and sign-out, and sign-out is a `POST`. The domain is enough to sign in
and gives nothing: what a person sees comes from their groups.

### Who sees what

- **Groups through the group-membership script**, as Úkoly asks it: every section's group, in
  parallel, fail-closed; a settled answer is kept 10 minutes, a service that did not answer 1
  minute, and _Zkusit znovu_ asks again at most every 10 seconds. A section shows only when its
  group answered _member_; for the groups the script did not answer the overview says the check
  failed, and nobody is signed out (product decision 15). The sources' cards and the links for
  everybody still show, since they need no group.
- **A guide is found by its key within what the person may read**: the sections of their groups
  and the shared guides. A guide of a section they are not in answers 404, the same page as a
  guide that does not exist or was deleted (`12e`), so its existence leaks nothing. The same
  holds for a link's edit, move and remove paths; its _Vrátit_ answers as for a link already
  deleted (_Odkaz už vrátit nejde._), whether it exists or not.
- **Administrators keep Settings only** (product decision 8): the sections, their groups and the
  administrators. Being an administrator opens no section and edits no guide or link. Their list
  is read on every request; the last cannot be removed.
- **The group addresses are not secret, the groups' members are.** The portal never lists a
  group's members; it only asks whether one address is in it.

### Who may change what

- **A member of the association keeps the guides and the links of the sections whose groups
  they are in, plus the links for everybody and the shared guides** (product decision 8).
  _Member of the association_ means a member of the group of the one section marked
  `keeps_content` (Spolek). So a guide or a link of a section is changed by a person in **both**
  that section's group and the Spolek group; a shared guide or a link for everybody by anybody
  in the Spolek group (`12b`, `12c`). A person who cannot read a section cannot change it, and
  the rule is checked on the server inside the transaction that makes the change, not only by
  hiding a button.
- **A move needs the right at both ends.** Moving a guide or a link to another section, sharing
  a guide or unsharing it is allowed only to a person who may change it where it is and where it
  goes, so nobody publishes a section's guide they cannot keep or pushes one into a section they
  cannot read.
- **A save never silently overwrites another's** (product decision 12): the form carries the
  guide's `version`, and the update is one statement with `WHERE version = ?`. No row changed
  means somebody saved first, and the page shows the guide as it is now beside the unsaved text
  (`13c`). Moving a guide between a section and _shared_ is a save like any other.
  A link's edit and removal carry its `version` too, and its move the order the person saw; a
  change made meanwhile, or a right lost meanwhile, writes nothing.
- **Deleting a guide is a member's, after a confirmation** (product decision 13): the guide and
  its history go in one transaction. Nothing of it is kept.
- **Every change to a guide writes its event** in the same transaction, so the history cannot
  fall behind what it records.
- **CSRF**: `Origin` against `APP_ORIGIN` and a token in the session, on every form, the preview
  included.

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

### The links

- **`https://` only** (`15b`), checked on the server; `javascript:`, `data:` and plain `http://`
  are refused. A label is at most 80 characters, and every text is rendered through JSX.
- **Every page sets `Referrer-Policy: same-origin`**, so a linked site never learns a guide's or
  a section's address. A link to Google Drive shares nothing: Drive decides who opens it, and the
  form says so.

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

### The sources

- **A secret per source** (`PORTAL_SOURCE_SECRET_<SOURCE>`): the portal signs each request with
  the envelope Účty's status API checks (HMAC-SHA256 over the timestamp and the payload, a window
  of 5 minutes). A leaked secret lets its holder ask that one source what waits for any address:
  counts, a time and a link. It opens no other source and nothing in the portal.
- **The source decides**, by its own rules, what waits for the address; the portal sends only the
  signed-in person's address, never another.
- **An answer is read under a strict schema**, from the source's configured URL over HTTPS, with
  a short timeout and at most 16 KiB of body:
  - at most 10 cards;
  - each card a `kind` that source is known to give, a `count` that is an integer from 0 to
    9 999, an `oldestAt` instant or a `dueOn` day, and an `href` that is `https:` on that
    source's own configured origin;
  - **anything more is dropped**: an unknown field is never stored or shown, a card that fails
    the schema is left out and reported to Sentry with the source and the field (never the
    address), and an answer that is not JSON, too large or late counts as no answer. So a source
    that answers a name, a title or a link elsewhere puts none of it on a page.
- **The answer is kept as the last answer** for that address and source (product decision 14),
  only in its validated form, and it is what the card shows while the source does not answer.
- **The answer is not signed**: the portal asked a configured URL over HTTPS, and an in-process
  app is reached through the host on the same machine.

### The group-membership script

As Úkoly: the address, one group and the script's secret in the body over HTTPS. The script
answers only for groups in its own `allowedGroups`, which bounds what a leaked secret could ask;
every section's group goes there too. Saving a section whose group the script does not know is
refused, and a group it stops knowing later is flagged on its row in Settings (`20a`), since such
a section opens to nobody.

### Startup and configuration

As Publikace: production is the default and never falls back, `createPortal` refuses to start
without a required variable, the fake app binds only to `127.0.0.1`, `.env` is never opened by
tools or agents, and the repository holds only fictional data on the `.test` domains.

## Accepted risks

- **Every member who keeps a section may change or delete any of its guides and links.** A
  volunteer group without a coordinator; the history names who changed a guide, a removed link is
  restored from the toast (`15c`), and a deleted guide is what the confirmation warned of.
- **Anybody with a shared guide's address reads it, and the address can be guessed.** By design
  (product decision 10); the form says so before saving.
- **A person sees a section for up to 10 minutes after leaving its group**, as in Publikace and
  Úkoly.
- **The web's process holds the portal's secrets**, as it holds the other apps' (log 0084). The
  portal adds little to that reach: no Google token and no mail.
- **What members write is theirs to keep sensible.** The portal caps sizes and lets no markup
  through; it cannot stop a member writing a sensitive thing into a guide their group then
  reads, or into a shared one.

## Personal data

| Data                                    | Whose                                   | Why it is kept                                     | Kept until                                                                |
| --------------------------------------- | --------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------- |
| Address and Google name                 | people on the domain                    | who changed a guide or a link, who administers     | while a guide, an event, a link, an administrator or a session names them |
| A guide's history: who, when, what kind | members of the association              | the record of who changed a guide                  | 3 years after the change, or until the guide is deleted                   |
| Who changed a guide last                | the same                                | the guide's page and list (`12a`, `12b`)           | with the guide                                                            |
| The sources' last answers               | anybody a source has answered for       | an unavailable source keeps its card (decision 14) | 30 days after it arrived, or until the source answers an empty list       |
| What members write into a guide         | the association; sometimes about people | the guide                                          | with the guide                                                            |
| Sessions                                | anyone who signed in                    | sign-in                                            | deleted after they expire                                                 |
| Logs                                    | operations                              | errors and changes                                 | 30 days, no session ids, addresses masked                                 |

The history keeps no text of a guide, only who changed it, when, and whether it was edited,
shared, unshared or moved (`12b`). A shared guide shows the day of its last change and no name
(`14a`). The association is the controller; the people whose data it is are on its domain and
work with it. No separate privacy page.
