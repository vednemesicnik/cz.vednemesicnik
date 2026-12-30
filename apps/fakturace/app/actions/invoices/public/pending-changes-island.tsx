import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { WaitLine } from '@vednemesicnik/ui/public/wait-line/component.tsx'

import { primaryButton, secondaryButton } from '../../../ui/public/button.ts'
import { createDelayedWait } from '../../../ui/public/delayed-wait.ts'
import {
  cardBoxStyle,
  cardSurfaceStyle,
  questionBodyStyle,
  questionTitleStyle,
} from '../../../ui/public/question.ts'

/**
 * *Neuložené změny* — the only question this app asks on the way out (`5f`).
 *
 * It belongs to the editing of an invoice that has already been issued, and to nothing else.
 * That screen keeps **pending changes**: it does not write itself, every save files a new
 * document version and a line of history, and `5b` gives it its own *Zahodit změny*. So the
 * window's claim is true here — which is exactly what `9g` says makes the difference: *„okno
 * Neuložené změny je pravdivé jen ve světě, kde neuložené změny existují."* On the koncept that
 * world does not exist, autosave having abolished it, and there this island is never mounted.
 *
 * ## What counts as pending
 *
 * An edit somebody made, not a difference somebody could compute. The flag is raised by `input`
 * and `change` coming off the form, so a value an island normalises for itself while hydrating
 * never reads as a change, and the fill from the register does — it is dispatched as an edit
 * because that is what it is.
 *
 * ## Why the question is not asked twice
 *
 * Saving and discarding are answers, so neither is interrupted by the question about them
 * (`5f`: *„to už je odpověď člověka"*). A submit and a press of the head's *Zahodit změny* both
 * put the flag down before the navigation they cause.
 *
 * ## Without a script there is none
 *
 * A catch on the way out cannot be built without one, and `5f` says so rather than pretending
 * otherwise. There the saving is a press because nothing else exists, and the head's own
 * *Zahodit změny* is an ordinary link that reloads the form from the stored record.
 */

interface PendingChangesProps extends SerializableProps {
  /** The form it watches — the page's own `FORM_ID`. */
  formId: string
  /** The number the sentence names, which an issued invoice always has. */
  number: string
}

/* The foot of the card. `5f` draws the way out on the left and the act on the right, with the
   opposite act between them — the one place in the app a card carries three. */
const footerStyle = css({
  display: 'flex',
  gap: '10px',
  justifyContent: 'flex-end',
  marginTop: '4px',

  /* The way out stays at the left edge whatever the other two do, which is what tells it apart
     from them at a glance — `Navigace a hlášky → Dialog`, *„odchod vlevo"*. */
  '& > :first-child': { marginRight: 'auto' },
})

export const PendingChangesIsland = clientEntry(
  import.meta.url,
  function PendingChangesIsland(handle: Handle<PendingChangesProps>) {
    /** Whether anything has been typed since the page was drawn or last answered for. */
    let isPending = false
    /** Where the person was going when the question interrupted them. */
    let destination: string | null = null
    let card: HTMLDialogElement | null = null
    let wait = createDelayedWait(handle)

    function form(): HTMLFormElement | null {
      let element = document.getElementById(handle.props.formId)
      return element instanceof HTMLFormElement ? element : null
    }

    /** An answer given: the flag goes down so the act it causes is not asked about. */
    function answered(): void {
      isPending = false
      card?.close()
    }

    /**
     * The exit the question interrupted, taken now that it has been answered.
     *
     * Handed to the browser rather than navigated in place, for the reason the head's *Zahodit
     * změny* carries too: a diffed navigation would leave this form standing with everything
     * still typed into it, because an input somebody has edited no longer reads its `value`
     * attribute. Leaving a screen whose changes were just answered for is the one moment worth
     * the whole document.
     */
    function leave(): void {
      let next = destination
      destination = null
      if (next !== null) window.location.assign(next)
    }

    /**
     * Saves, and then lets the exit through — *„dělá totéž co tlačítko v hlavičce […] a pak
     * pustí odchod"*.
     *
     * Sent by hand rather than by submitting the form, because a submit would navigate to the
     * doklad and the exit the person actually asked for would be lost. Asked for JSON, the
     * server answers a save with 204; a refusal redirects to the sign-in, and `manual` keeps
     * that from ending on a page that reports `ok`.
     */
    async function save(): Promise<void> {
      let element = form()
      if (element === null) return

      let fields = new FormData(element)
      fields.set('intent', 'save')

      wait.begin()
      let response = await fetch(element.action, {
        body: fields,
        headers: { Accept: 'application/json' },
        method: 'POST',
        redirect: 'manual',
      }).catch(() => null)
      wait.end()

      /* A refusal keeps the card open and the changes pending: the screen behind it is still
         the one holding the work, and the save is the thing to try again. */
      if (response?.status !== 204) return

      answered()
      leave()
    }

    function discard(): void {
      answered()
      leave()
    }

    handle.queueTask(() => {
      let element = form()
      if (element === null) return

      let signal = handle.signal
      let note = () => {
        isPending = true
      }

      element.addEventListener('change', note, { signal })
      element.addEventListener('input', note, { signal })
      element.addEventListener('submit', answered, { capture: true, signal })

      /* The head's own *Zahodit změny*, which is a link and not this island's: it navigates
         back to the form's address, and it is an answer, so it is not asked about. */
      document.addEventListener(
        'click',
        (event) => {
          let target = event.target
          if (target instanceof Element && target.closest('[data-discard]') !== null) answered()
        },
        { capture: true, signal },
      )

      /*
       * In the capture phase, so it runs before the runtime's own listener, which would commit the
       * new address. A navigation that cannot be cancelled is let through: a question about it is
       * one nobody can answer. So is a form being sent, such as *Odhlásit se*: the exit is taken
       * later by its address alone, which would turn the `POST` into a `GET`.
       */
      window.navigation.addEventListener(
        'navigate',
        (event) => {
          if (!event.cancelable || event.formData !== null) return
          if (!isPending || card === null || card.open) return

          destination = event.destination.url
          card.showModal()
          event.preventDefault()
          event.stopImmediatePropagation()
        },
        { capture: true, signal },
      )
    })

    return () => (
      <dialog
        aria-labelledby={`${handle.id}-title`}
        mix={[
          cardSurfaceStyle,
          /* Bound from the element rather than in setup, which runs on the server too and has
             no `document` to look the card up in. */
          ref((node: HTMLDialogElement) => {
            card = node
          }),
          /* Escape is the second way out and goes the same way as *Zpět*: one behaviour, one
             piece of code. The destination is dropped, so the person stays where they were. */
          on('close', () => {
            destination = null
          }),
        ]}
      >
        <div mix={cardBoxStyle}>
          {wait.isShown() ? <WaitLine place="edge" /> : null}
          <h2 id={`${handle.id}-title`} mix={questionTitleStyle}>
            Neuložené změny
          </h2>
          {/*
            The cost of saving, not the threat of losing: somebody leaving a form is leaving it
            on purpose and what they need to know is what the save would *do* — a version of the
            document and a line in the history that both outlive the moment.

            **Conditional, because the unconditional sentence is untrue.** Both consequences hang
            on one and the same set of fields — the ones the sheet prints, which `describeChanges`
            names and `hasEditSinceFiled` compares. Change only the address an invoice is sent to,
            or whether it goes by e-mail or on paper, and the save files no version and writes no
            history. *Verze dokladu* rather than *verze PDF* for the other half of it: what is
            kept is the version, while the file itself is overwritten.
          */}
          <p mix={questionBodyStyle}>
            {`Změny ve faktuře ${handle.props.number} nejsou uložené. Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze a záznam v historii.`}
          </p>
          <div mix={footerStyle}>
            <button
              mix={[
                secondaryButton,
                on('click', () => {
                  card?.close()
                }),
              ]}
              type="button"
            >
              Zpět
            </button>
            {/*
              Not red. Red is the app's word for storno, odpis and mazání — acts that reach the
              doklad; throwing away an unsaved edit does not touch it.
            */}
            <button mix={[secondaryButton, on('click', discard)]} type="button">
              Zahodit změny
            </button>
            <button mix={[primaryButton, on('click', () => void save())]} type="button">
              Uložit změny
            </button>
          </div>
        </div>
      </dialog>
    )
  },
)
