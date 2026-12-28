import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, on, ref } from 'remix/component'

import { primaryButton, secondaryButton } from '../../../ui/public/button.ts'
import { SHEET_FRAME_ID } from './sheet-frame-id.ts'

interface PrintSheetProps extends SerializableProps {
  /**
   * Whether the dialog opens on arrival, without anybody pressing anything.
   *
   * True for one caller: *Vystavit a vytisknout* (`5d`), which issues and lands here — and the
   * landing **is** the act, so a screen that then waited to be asked again would have named
   * something it did not do. The button stays where it is for the second copy.
   */
  onArrival?: boolean
  /**
   * Whether this is also the state's own act — *Vytisknout* on a paper invoice in *K odeslání*.
   *
   * `6d`: the two are one word for one act, so the bar draws one button, on the right, as the
   * primary. A link to this same screen beside it would be the act named twice.
   */
  isPrimary?: boolean
}

/**
 * The way out to paper, and the screen's one claim on ⌘P.
 *
 * It prints **the frame's own window**, not this one. `window.print()` here would put the
 * app's chrome on the page and clip the sheet at whatever the frame happens to show — the
 * one mistake on this screen that produces a plausible document instead of an error, so
 * it would be found by somebody holding a printout rather than by anything failing.
 *
 * **It is called `Tisknout` and promises paper, nothing else.** `27 Doklad` 6a puts
 * *Stáhnout PDF* on the same bar, and that one hands over the file written at issue; this
 * prints the sheet as it is drawn right now, from today's data. The old name — *Tisknout /
 * uložit PDF* — promised a file too, and then handed over a different one than the invoice
 * actually has, which nobody would have noticed. One control on the screen says PDF now.
 *
 * Secondary, unless it *is* the state's own action (`isPrimary`): the bar's primary belongs to
 * that action (`7d`), and `button.ts` allows one primary per screen.
 *
 * The frame is looked up by id rather than handed over: the two sit in different parts of
 * the screen, and a client entry's props are serializable data, never an element.
 *
 * No fallback to `window.print()` when the frame is missing. Printing nothing is a button
 * that visibly did not work; printing the chrome is a document somebody files.
 */

export const PrintSheetButton = clientEntry(
  import.meta.url,
  function PrintSheetButton(handle: Handle<PrintSheetProps>) {
    function print(): void {
      let frame = document.getElementById(SHEET_FRAME_ID)
      if (!(frame instanceof HTMLIFrameElement)) return

      frame.contentWindow?.print()
    }

    /*
     * The sheet is a `srcdoc` document of its own, and printing one the browser has not
     * finished parsing prints a blank page. Its `load` is the only honest signal for that;
     * a document already complete by the time this hydrates gets no second one, which is why
     * the state is checked rather than only listened for.
     */
    function printWhenReady(): void {
      let frame = document.getElementById(SHEET_FRAME_ID)
      if (!(frame instanceof HTMLIFrameElement)) return

      if (frame.contentDocument?.readyState === 'complete') {
        print()
        return
      }

      frame.addEventListener('load', print, { once: true })
    }

    return () => (
      <button
        mix={[
          handle.props.isPrimary === true ? primaryButton : secondaryButton,
          on('click', print),
          /*
           * ⌘P is the one keystroke this screen takes from the browser, and taking it is a
           * repair rather than an exception: left alone it prints *this* document — the desk,
           * the bar and the breadcrumb, with the sheet shrunk in the middle — because the
           * sheet is a separate document inside the frame. The shortcut and the button are
           * the same act, so they are defined together.
           *
           * On `document`, not on the button: a shortcut that only worked while the button
           * had focus would not be one. The `signal` is what unbinds it.
           */
          ref((_node, signal) => {
            document.addEventListener(
              'keydown',
              (event) => {
                if (event.key !== 'p' || !(event.metaKey || event.ctrlKey) || event.altKey) return

                event.preventDefault()
                print()
              },
              { signal },
            )

            if (handle.props.onArrival === true) printWhenReady()
          }),
        ]}
        /* The draft's bar is a form, so a button that did not say otherwise would submit
           it and save the invoice instead of printing it. */
        type="button"
      >
        Tisknout
      </button>
    )
  },
)
