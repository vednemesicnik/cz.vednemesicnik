import type { Handle } from 'remix/component'
import { clientEntry, css, Frame, navigate, on, ref } from 'remix/component'

import { forgetAnswer, stashAnswer } from '../../actions/public/frame-answers.ts'
import { resolveFrame } from '../../actions/public/resolve-frame.ts'
import { lowerBanner, raiseBanner } from '../../actions/public/screen-banner.ts'
import { bannerStyle } from './banner.ts'
import { asCard } from './question-mode.ts'
import {
  ACT_UNANSWERED,
  cardBoxStyle,
  cardSurfaceStyle,
  QUESTION_TITLE_ID,
  QUESTION_UNREACHABLE,
} from './question.ts'

/**
 * The card, opened where the reader is standing and gone without the history noticing.
 *
 * `10a` (90 Adresy a routování), since 2 Sep 2026: *„karta nepřidává nic, protože není adresa:
 * otevře se tam, kde člověk stojí, a zavře se, aniž se historie dotkla."* Every act's question
 * has a path of its own, so a trigger is an ordinary link to it — without a script that link
 * *is* the question, as a page. This cancels the click, fetches the same address in card shape
 * and opens a `<dialog>` over the screen; nothing navigates, so the list keeps its filter in
 * the address bar and *Zpět* leads where the reader came from.
 *
 * ## Why a `<dialog>` and not a popover
 *
 * `showModal()` is the whole of what a confirmation needs and none of what it does not: the
 * rest of the document goes inert from the specification, focus moves in, Escape is answered,
 * and a modal does not light-dismiss — *„klik mimo nezavírá"*. A popover
 * leaves the page behind it live, closes on an outside click and has no focus trap.
 *
 * ## One behaviour for both ways out
 *
 * Escape and the button close by the same path, because the element's own `close` event is
 * what this listens to — `Navigace a hlášky → Dialog`: *„Esc je druhá cesta ven — jedno chování,
 * jeden kus kódu."* Written as two handlers, the focus hand-back would live twice.
 *
 * ## The card is fetched before it is opened
 *
 * *„Karta se otevře, až obsah dorazí"* — a card drawn empty is a plane over nothing, and a
 * skeleton would draw a title and two lines that are replaced 80 ms later by different ones.
 * So the answer is fetched first and stashed for the frame that renders it, which is what
 * keeps the question to a single request. `resolveFrame` is what draws `9g`'s line across the
 * window if the server takes longer than 300 ms, and in the ordinary case nothing is drawn at
 * all and the card simply appears.
 */

/** The region the question is drawn in, so a refusal can be put back into it. */
const QUESTION_FRAME = 'question'

/*
 * The live region is an address, not a drawing — and it is a real box rather than `display:
 * contents`, because what is not in the accessibility tree cannot announce anything, and that
 * is the one thing it is here for.
 *
 * Empty it has no height, but it is still an item of the card's column and so still earns the
 * `14px` gap under it. While the banner inside is hidden that gap is taken back, so a card with
 * nothing to say is drawn exactly as it was before this region existed.
 */
const regionStyle = css({
  '&:has(> [hidden])': { marginBottom: '-14px' },
})

export const QuestionDialog = clientEntry(import.meta.url, function QuestionDialog(handle: Handle) {
  /** The act being asked about, or nothing when no card is open. */
  let asking: string | null = null
  /** The control the card was opened from, which focus goes back to. */
  let trigger: HTMLElement | null = null
  let surface: HTMLDialogElement | null = null
  /** The box the question is drawn in — watched, because the frame fills it on its own. */
  let content: HTMLElement | null = null
  /** The banner above the question, which outlives the card the refusal is about. */
  let problem: HTMLElement | null = null
  let fetching = false

  /**
   * The two places a card can speak from, and why neither is built when it speaks.
   *
   * `9g`, *Potvrzení bez odpovědi*, since 11 Sep 2026: the refusal the server drew goes to the
   * region above the frame, the press that got no answer to the slot above the footer. Both are
   * on the page before there is anything to put in them — a live region that arrives together
   * with its text is announced unreliably, as measured — so this only ever writes.
   *
   * The slot is looked up rather than held: it belongs to the card, and the card is replaced
   * whole by every refusal. The region is the island's own and is held by its `ref`.
   */
  function slot(): HTMLElement | null {
    return content?.querySelector<HTMLElement>('[data-card-message]') ?? null
  }

  function say(place: HTMLElement | null, message: string): void {
    if (place === null) return
    place.textContent = message
    place.hidden = false
  }

  /** Both of them, because the card says at most one thing about the act it is asking. */
  function hush(): void {
    for (let place of [problem, slot()]) {
      if (place === null) continue
      place.hidden = true
      place.textContent = ''
    }
  }

  /**
   * Opens the card for a trigger, once the question has arrived.
   *
   * A failure leaves the reader on a page that is intact and still true, and `9g` says where the
   * message goes: *„banner na té obrazovce, ne prázdná karta a ne celá stránka."* The console
   * line stays beside it — `entry.ts`'s argument that a frame failure has to be findable is
   * about us, and the banner is about the person who pressed the control.
   *
   * The banner comes down before the next attempt rather than when one succeeds: it is the
   * screen's last answer either way, and clearing it here is what stops a message about a click
   * two minutes ago standing over a card that has just opened.
   */
  async function ask(link: HTMLAnchorElement): Promise<void> {
    if (fetching || asking !== null) return
    fetching = true
    lowerBanner()
    hush()

    try {
      stashAnswer(await resolveFrame(asCard(link.href)))

      /* The menu the act was chosen from folds, the way it did when the click still
         navigated: two layers of the same controls under a dimmed page read as a fault. */
      let menu = link.closest<HTMLDetailsElement>('details[data-menu]')
      if (menu !== null) menu.open = false

      trigger = link
      asking = link.href
      await handle.update()
      await filled()
      surface?.showModal()
    } catch (error) {
      /* Back to no card at all. Left half-open, `asking` would turn every later click into a
         cancelled one with nothing to show for it — the trigger would simply stop working. */
      asking = null
      trigger = null
      void handle.update()
      raiseBanner(QUESTION_UNREACHABLE)
      console.error('Question card:', error)
    } finally {
      forgetAnswer()
      fetching = false
    }
  }

  /**
   * Waits until the question is actually in the card.
   *
   * *„Karta se otevře, až obsah dorazí"* — and the frame's own resolve is a detached promise
   * with neither an event nor a handle to await (`resolveClientFrame` in `@remix-run/component`). What it does leave behind is the element it renders, so that is what
   * is waited for. Without this the card opens on an empty box: focus lands on the `<dialog>`
   * rather than on the way out, and `aria-labelledby` names a heading that is not there yet.
   *
   * The heading is what it waits for, and not merely something being in the box: the banner's
   * region stands in that box from the start, so a first child proves nothing. It is also the
   * exact thing the card is opened for — `aria-labelledby` names it — and it arrives inside the
   * frame rather than beside it, which is why the watch reaches into the subtree.
   */
  function filled(): Promise<void> {
    let box = content
    if (box === null || titled(box)) return Promise.resolve()

    return new Promise((resolve) => {
      let watch = new MutationObserver(() => {
        if (!titled(box)) return
        watch.disconnect()
        resolve()
      })

      watch.observe(box, { childList: true, subtree: true })
      handle.signal.addEventListener('abort', () => {
        watch.disconnect()
        resolve()
      })
    })
  }

  function titled(box: HTMLElement): boolean {
    return box.querySelector(`#${QUESTION_TITLE_ID}`) !== null
  }

  /**
   * Hands focus back to the control the card was opened from.
   *
   * The browser tries to restore focus to whatever had it, which is the menu item — but that
   * item is inside a `<details>` this closed on the way in, so focus falls to `<body>` and
   * the reader is left nowhere. A folded menu hands over its `<summary>` instead, which is what
   * `row-actions` does with Escape.
   */
  function returnFocus(): void {
    let menu = trigger?.closest<HTMLDetailsElement>('details[data-menu]')
    let target =
      menu === null || menu === undefined || menu.open
        ? trigger
        : menu.querySelector<HTMLElement>('summary')

    target?.focus()
  }

  /** Where the reader stands, in the shape a redirect answers with — no fragment. */
  function here(): string {
    return window.location.origin + window.location.pathname + window.location.search
  }

  /**
   * Posts the act, then puts the answer where it belongs.
   *
   * A redirect is the server saying the question is closed. Which of the two things happens
   * next is decided by the address it answers with — `10a`, *Rozhoduje adresa odpovědi*:
   * the act that answers the address the reader is standing on repaints that place and adds
   * nothing to history, while the one whose screen has just ceased to exist (*Smazat
   * koncept* over the doklad) has to navigate, and does it with `replace`.
   *
   * Either way the answer is stashed for the render that follows, so the act costs one
   * request and the flash toast is not spent on a response nobody draws.
   *
   * **An answer that is not a redirect is a refusal**, and a refusal leaves the card standing
   * with what was typed in it (`9g`). It is the question again, in card shape, so it goes
   * back into the frame it came from.
   */
  async function decide(form: HTMLFormElement, submitter: HTMLElement | null): Promise<void> {
    let formData = new FormData(form, submitter)
    /* A button may send the same form somewhere else — the word at the foot of a card,
       `QuestionForm` — and the browser honours its `formaction` where no script runs, so this
       does too. */
    let action =
      submitter instanceof HTMLButtonElement && submitter.hasAttribute('formaction')
        ? submitter.formAction
        : form.action

    /* Which screen the act was chosen on, which the card cannot know and the browser can.
         `backFrom` on the server reads it and refuses anything that is not ours; without it a
         payment written from the table would answer with the doklad. */
    formData.set('from', window.location.pathname + window.location.search)

    /* Whatever the last press left behind goes before this one starts, the way `ask` lowers the
       screen banner: a sentence about a press two minutes ago standing over a fresh answer is
       the one thing both places must never do. */
    hush()

    try {
      let answer = await resolveFrame(action, {
        encType: form.enctype,
        formData,
        method: form.method,
      })

      if (!answer.redirected) {
        let question = handle.frames.get(QUESTION_FRAME)
        /* Gone means the card was closed while the act was in flight. The refusal has nowhere
           to be drawn and nobody is waiting for it, but it is still what the server said. */
        if (question === undefined) throw new Error(`Refused with no card to say so: ${action}`)

        await question.replace(answer.body ?? (await answer.text()))

        /* `9g`, of a refusal that names a control: *„fokus jde na to pole."* The card was
           already open when the answer arrived, so the browser's own autofocus pass is long
           over and the `autofocus` the server drew — which is what carries this on the
           question's page — does nothing here. The state is the address: one control at a
           time is invalid, and it is the one the sentence stands under. */
        let named = content?.querySelector<HTMLElement>('[aria-invalid="true"]')
        if (named !== null && named !== undefined) {
          named.focus()
          return
        }

        /* Nothing to move to, so the refusal is about the doklad and its sentence is the
           banner over the question — which `9g` gives to `role="alert"`, because focus does
           not go there. The card hands the words over rather than drawing them. */
        let handed = content?.querySelector<HTMLElement>('[data-problem]')?.textContent
        /* A refusal that names neither a control nor the doklad says nothing here rather than
           opening an empty box over the question — the card is standing and readable, and the
           status is what the server already answered with. */
        if (handed !== null && handed !== undefined && handed !== '') say(problem, handed)
        return
      }

      stashAnswer(answer)
      surface?.close()
      /* The frame goes before the screen reloads, not in `close`, which the browser runs later: a
         frame still standing is reloaded with the rest, at the address of a question already
         answered — and for a payment just taken back, at an address that no longer exists. */
      asking = null
      await handle.update()

      if (answer.url === here()) {
        await handle.frames.top.reload()
        return
      }

      try {
        await navigate(answer.url, { history: 'replace' })
      } catch (error) {
        if (!isSuperseded(error)) throw error
      }
    } catch (error) {
      /* The card stays open with what was typed in it and the confirm stays pressable — the act
         went out, so this is the opposite of a refusal from the state, where the question is
         dead. What the sentence may claim is `question.ts`'s business. The console line is
         beside it for the same reason as in `ask`: the banner is for the person, this is for
         us. */
      say(slot(), ACT_UNANSWERED)
      console.error('Question decision:', error)
    } finally {
      forgetAnswer()
    }
  }

  return () => (
    <dialog
      aria-labelledby={QUESTION_TITLE_ID}
      mix={[
        cardSurfaceStyle,
        /*
         * Both listeners are on the document, in the capture phase, because what they act on
         * is rendered by the server anywhere on the page — a row's menu, the panel, the head
         * of the doklad — and inside a frame for the card's own form.
         *
         * The runtime captures `submit` on the document as well, and only notes it there:
         * cancelling the event here leaves it with no navigation to intercept.
         * `dropRepeatSubmissions` is registered before `run()`, so it goes first — and a press
         * it has already thrown away arrives here `defaultPrevented`.
         *
         * Bound from the element's own `ref` rather than in setup, because setup runs on the
         * server too and there is no `document` there.
         */
        ref((node, signal) => {
          surface = node

          document.addEventListener(
            'click',
            (event) => {
              if (event.defaultPrevented || event.button !== 0) return
              /* A modified click is the reader asking for a second tab, and the question's
                   own page is exactly what belongs there. */
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

              let source = event.target
              let link =
                source instanceof Element ? source.closest<HTMLAnchorElement>('a[data-ask]') : null
              if (link === null) return

              event.preventDefault()
              void ask(link)
            },
            { capture: true, signal },
          )

          document.addEventListener(
            'submit',
            (event) => {
              if (event.defaultPrevented) return

              let form = event.target
              if (!(form instanceof HTMLFormElement)) return
              if (!node.contains(form)) return

              event.preventDefault()
              void decide(form, event instanceof SubmitEvent ? event.submitter : null)
            },
            { capture: true, signal },
          )
        }),
        /* The element's own event, so Escape and the way out cannot come to differ: the key
             fires `cancel` and then `close`, and the button reaches `close` through the click
             below. */
        on('close', () => {
          asking = null
          hush()
          /* After the update rather than inside the event: the browser is still finishing
               its own focus restoration while `close` runs, and a `focus()` called into the
               middle of that is one the browser then overrides. */
          void handle.update().then(() => returnFocus())
        }),
        on('click', (event) => {
          let source = event.target
          let out = source instanceof Element ? source.closest('[data-close]') : null
          if (out === null) return

          event.preventDefault()
          surface?.close()
        }),
      ]}
    >
      <div
        mix={[
          cardBoxStyle,
          ref((node) => {
            content = node
          }),
        ]}
      >
        {/* Above the frame, so it survives the card the refusal replaced. Shown, the box inside
            it is the column's first item, which is where the banner has always stood: over the
            title. */}
        <div mix={regionStyle} role="alert">
          <div
            hidden
            mix={[
              bannerStyle,
              ref((node) => {
                problem = node
              }),
            ]}
          />
        </div>
        {asking === null ? null : <Frame name={QUESTION_FRAME} src={asCard(asking)} />}
      </div>
    </dialog>
  )
})

/**
 * Whether a navigation ended because another one took the wheel.
 *
 * A redirect the runtime can see in the answer earns a replacement of its own — the same
 * address written over the same entry, started inside the interception and not awaited. That
 * supersedes the navigation which is rendering, and a superseded one rejects. By then the page
 * is on screen, so there is nothing here a reader or a console would want to hear about.
 */
function isSuperseded(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}
