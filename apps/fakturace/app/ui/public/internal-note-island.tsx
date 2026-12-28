import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, on, ref } from 'remix/component'

/**
 * The internal-note panel, hydrated: every way out saves, and none of them reloads the page.
 *
 * Three things the server cannot do, all of them decided by design on 13 Aug 2026 and all of
 * them cheap only together:
 *
 * 1. **Saving without navigating.** The form posts and the server answers a redirect, which
 *    moves the address and repaints the whole screen — in the invoice table that carries the
 *    reader off to the doklad for the sake of one sentence. Once *every* way out of the panel
 *    saves, that would happen on each click into the next row, so design made this a condition
 *    of shipping the panel rather than an improvement to it. The post is the same one the form
 *    would have sent, taken straight off the form so the CSRF token travels with it, and it is
 *    a `fetch` rather than a frame navigation because a navigation commits the address it was
 *    sent to whichever frame it renders into.
 * 2. **The menu closes when the panel opens**, and the panel then belongs to the `⋯` that
 *    carried the item — *„panel nikdy nestojí nad svým vlastním menu, dvě vrstvy téhož ovládání
 *    vypadají jako chyba vykreslení"*. The anchor has to move with it: an invoker inside a
 *    closed `<details>` is not rendered, so `position-anchor: auto` would have nothing to hold.
 * 3. **A click beside the menu closes the menu.** `<details>` never had that, and `row-actions`
 *    has said so in a comment since it was written.
 *
 * **What it deliberately does not do is intercept Esc or the click outside.** Both already close
 * a popover, and closing is what saves — so the rule *„zahodit smí jen panel, jehož obsah se dá
 * napsat znovu"* falls out of one `toggle` listener rather than out of three key handlers. Same
 * for the drag that starts inside the panel and ends outside it: light dismiss reads the
 * `pointerdown`, which was inside, so selecting text with the mouse does not close anything.
 *
 * **Nothing here draws the note.** What a saved note looks like is the server's, in one place,
 * and this asks for it again: the doklad hangs a frame on the note's own address and gets that
 * region back, while in the table the sentence lives in a cell of a page with no address but
 * its own, so what comes back is the page. Either way the region that changed is the whole of
 * the confirmation — `9g` card 4, *a successful partial update says nothing*.
 *
 * **Without JavaScript nothing here happens and the form submits as a form** — the panel still
 * opens where it was clicked, *Hotovo* still saves, and the page reloads on the screen the
 * hidden `from` names. That is the fallback, and it is the absence of this file rather than a
 * second implementation of it.
 */

interface InternalNoteProps extends SerializableProps {
  /** The frame that draws this note where one does. Absent everywhere else, and that is the page. */
  frame?: string
}

/** The panel this element belongs to, or null before the browser has laid it out. */
function panelOf(node: Element): HTMLElement | null {
  let panel = node.closest('[popover]')
  return panel instanceof HTMLElement ? panel : null
}

export const InternalNoteIsland = clientEntry(
  import.meta.url,
  function InternalNoteIsland(handle: Handle<InternalNoteProps>) {
    /* What the far end already holds. A close that changed nothing must not post: in the table
       every click into the next row closes a panel, and most of them were only looked at. */
    let saved: string | null = null

    /**
     * The piece of screen this note is drawn in: the frame that names it, or the page.
     *
     * Looked up per save rather than held, because a handle kept across a reload is a handle
     * to a region that has since been drawn again. On the doklad the name finds the note's own
     * region; in the table nothing answers to it and the enclosing frame is the document.
     */
    function region() {
      let { frame } = handle.props
      return (frame === undefined ? undefined : handle.frames.get(frame)) ?? handle.frame
    }

    async function save(panel: HTMLElement): Promise<void> {
      let form = panel.querySelector('form')
      let field = panel.querySelector('textarea')
      if (!(form instanceof HTMLFormElement) || !(field instanceof HTMLTextAreaElement)) return

      let note = field.value
      if (saved === null) saved = form.dataset['noteSaved'] ?? ''
      if (note === saved) return

      let previous = saved
      saved = note

      /* `Accept` is the whole of the difference between the two callers this route has: asking
         for JSON gets `204` and leaves the drawing to the reload below, while the form the
         browser submits on its own gets the redirect it needs somewhere to land. */
      let response = await fetch(form.action, {
        body: new FormData(form),
        headers: { Accept: 'application/json' },
        method: 'POST',
      })

      if (!response.ok) {
        saved = previous
        /* The panel is the only place that can carry this: it is what the person was last
           looking at, and it still holds what they wrote. */
        panel.showPopover()
        return
      }

      await region().reload()
    }

    return () => (
      <span
        mix={[
          on('keydown', (event) => {
            if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return

            let panel = panelOf(event.currentTarget)
            /* Hiding is the whole of it: the `toggle` below turns every close into a save. */
            panel?.hidePopover()
          }),
          ref((node, signal) => {
            let panel = panelOf(node)
            if (panel === null) return

            panel.addEventListener(
              'toggle',
              (event) => {
                if (!(event instanceof ToggleEvent)) return
                if (event.newState === 'closed') void save(panel)
              },
              { signal },
            )

            /* *Hotovo* becomes the same gesture as Esc: closing. Left as a submit it would post
               and the server would redirect, so the one way out with a button on it would be
               the only one that repaints the page. */
            let form = node.closest('form')
            form?.addEventListener(
              'submit',
              (event) => {
                event.preventDefault()
                panel.hidePopover()
              },
              { signal },
            )

            /*
             * The menu the panel was opened from closes the moment it opens — `Navigace a hlášky →
             * Popover`: *"menu se zavře, panel vyjede pod «⋯»"*. Only the closing is done here;
             * the anchor is the server's, written onto the trigger and read by the panel, so it
             * holds on the engines where `ToggleEvent.source` does not exist yet.
             *
             * `beforetoggle` rather than `toggle`, so the menu is gone before the browser paints
             * the panel.
             */
            panel.addEventListener(
              'beforetoggle',
              (event) => {
                if (!(event instanceof ToggleEvent) || event.newState !== 'open') return

                let invoker = event.source
                let menu = invoker instanceof Element ? invoker.closest('details') : null
                if (menu !== null) menu.open = false
              },
              { signal },
            )
          }),
        ]}
      />
    )
  },
)
