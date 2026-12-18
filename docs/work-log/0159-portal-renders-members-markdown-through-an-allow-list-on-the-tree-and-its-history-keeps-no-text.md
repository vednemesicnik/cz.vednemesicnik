# 0159. Portál renders members' Markdown through an allow-list on the tree, and its history keeps no text

- Date: 2026-12-17
- Later: 0167
- Issues: #1498

## Context

Portál (`apps/portal`) is the first app in the repository to render text that a person wrote as
HTML: the guides, written in Markdown by members of the association (product decision 11). A
shared guide is read without a session at `/shared/{key}` (decisions 4, 6, 10). No Markdown or
HTML-sanitising package was in the workspace, and the Remix apps render everything through JSX.
Remix's `unsafeHTML` is the only way to set markup from a string, and it sanitises nothing.

The canvas had settled who changes a guide and that a deletion takes the history with it
(decisions 12 and 13, `12b`, `13d`). It had not settled what the history holds, how long it and
the sources' last answers are kept, or what happens to a deleted guide's key.

## Outcome

- **The renderer is a chain of the syntax-tree utilities**:
  1. `mdast-util-from-markdown`, with the GFM table extension only;
  2. `mdast-util-to-hast`, without raw HTML;
  3. `hast-util-sanitize`, with Portál's own allow-list of elements, attributes and protocols
     (`https`, `mailto`);
  4. `hast-util-to-jsx-runtime`, into Remix's `jsx`.

  Between the last two, Portál's own step keeps a link only when its address begins with
  `https:` or `mailto:`, because the sanitiser checks the protocol only of an address that has
  one and lets relative ones through. The page never sets HTML from a string, and Portál does
  not use `unsafeHTML`.
- **Raw HTML shows as text, and images are refused** when a guide is saved, so nothing a member
  typed disappears without a trace. The allow-list drops whatever gets past the save.
- **Only the Markdown is stored.** A guide is rendered on every read, so a tighter allow-list
  applies to every guide at once.
- **A guide's history records who, when and what kind of change, never the text.** Each entry is
  kept for 3 years. A source's last answer for an address is kept for 30 days, and is dropped
  when the source answers that nothing waits.
- **A deleted guide leaves no tombstone, and its key can be used again.** Only a shared guide
  answers at `/shared/{key}`, and a shared guide is public by definition, so an old link reaches
  nothing that is not public.

The whole of it is in [apps/portal/docs/security.md](../../apps/portal/docs/security.md), and
the data model is in
[apps/portal/docs/architecture.md § What it keeps](../../apps/portal/docs/architecture.md#what-it-keeps).

## What follows

- #1502 adds the six packages with exact versions, and its tests render hostile bodies against
  the allow-list. A reason to revisit the chain: Remix's runtime stops taking
  `hast-util-to-jsx-runtime`'s calls, or the guides need images, which would bring an upload, its
  own allow-list and a second decision.
- Another app that renders a person's Markdown starts from this chain, and moves it into
  `packages/` when it does (the rule of logs 0101 and 0103).
- Which section's members keep the guides and the links is a mark on one section
  (`keeps_content`). How an administrator sets that mark is open on the canvas (`03a`) and is
  decided with #1500.

## Turned down

- **`markdown-it` or `marked`, followed by a sanitiser of their HTML string.** The string would be
  parsed a second time, and the sanitiser and the browser could read it differently.
- **DOMPurify.** It needs a DOM on the server, which means `jsdom` and its weight.
- **Rendering at save and storing the HTML.** An old guide would keep markup from a looser rule.
- **The previous text in each history entry.** The canvas draws no comparison of versions
  (`12b`), and keeping only who and when holds less personal data.
- **A tombstone that reserves a deleted guide's key.** It protects nothing that is not already
  public, and it would block recreating a guide that was deleted by mistake under the key that
  the GitBook redirects use.
