# 0164. Portál's guide form works without script, and a refused save hands back the text

- Date: 2026-12-17
- Later: 0167
- Issues: #1502

## Context

Members write the association's guides in Portál (#1502, product decisions 8 and 10–13). The
canvas drew the form (`13a`–`13e`) with a live preview, a live character count and a key filled
from the title as the person types, all of which need script. Portál, like the other Remix apps,
draws every page on the server and keeps its forms working without the runtime. Log 0159 had
settled the renderer and the history. What it left open was how the form behaves around it.

## Outcome

- **_Náhled_ is a submit button** (`intent=preview`) of the same form. The page comes back drawn
  with what was typed and the guide under it in a dashed frame (`PreviewFrame`), and nothing is
  stored. No CSRF exemption: a preview carries the token like a save.
- **The key is offered from the title on the server.** When the key is empty, a preview or a
  refused save fills it from the title (without diacritics, hyphens between words). A save that
  was refused only for that says so (_Zkontrolujte klíč doplněný z názvu…_), so the person sees
  the key before it is locked. `new` is refused as a key, since `/guides/new` is the form.
- **The count is drawn by the server** and says how to refresh it (_Počet aktualizujete
  tlačítkem Náhled._) rather than pretending to be live.
- **A save refused because somebody saved first** (`WHERE version = ?`) answers 409 with the
  form filled with the guide as it is now, the last change's who and when, and the person's
  own text in an open `<details>`. Only the text comes back: the title and the visibility are
  read again from the form. Nothing of the refused text is stored.
- **Who may write is checked twice**: by the action, to draw the page, and again inside the
  write's transaction (`mayKeep`, now `data/keeper.server.ts`, shared by the links and the
  guides). A guide the person may not read, a deleted one, one that never was, and the edit or
  delete address of one they may only read all answer the same 404 page (`12e`), which names no
  reason. A taken key names the guide that holds it only to somebody who may read that guide.
- **Every change writes its event in the same transaction**: `edited` when the title or text
  changed, `shared`/`unshared`/`moved` when the section did, nothing when nothing did.
- **The table frame is focusable** (`ProseTable`: `role="region"`, `tabindex="0"`, a name), so a
  keyboard scrolls a wide table too.

## What follows

- The shared address `/shared/{key}` (#1503) reuses `GuideBody` and the store's `find`; the form
  and the guide's page already speak of it, behind the release gate.
- A body of 40 000 nested `>` takes about a second to parse. A save refuses it before the
  recursive steps, a preview draws nothing for a title or body over its limit, and Portál reads no
  form over 1 MB (`readForm()` answers it 413), so one request costs at most that second.
- The written design: [apps/portal/docs/architecture.md](../../apps/portal/docs/architecture.md)
  § What it keeps, [apps/portal/docs/security.md](../../apps/portal/docs/security.md) § What
  members write.

## Turned down

- **A live preview, count and key as an island.** It would duplicate the Markdown chain in the
  browser or call the server on every keystroke, for what one button does. Revisit if members
  ask for it.
- **The delete question as a `<dialog>` opened by script.** It sits on its own address
  (`/guides/{key}/delete`) as Settings' removals do, so it works without the runtime. Invoker
  commands (`commandfor`/`command="show-modal"`) could open a dialog without script; that is a
  change for every Remix app at once, not for one dialog.
