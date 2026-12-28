import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'

import type { IssueVariantRow } from '../invoice-actions.ts'
import { primaryButton, secondaryButton } from './button.ts'
import { Divider } from './divider/component.tsx'
import { focusRing } from './focus.ts'
import { menuItem, menuPanel } from './menu-style.ts'
import { watchRedraw } from './server-redraw.ts'

/**
 * An act that names itself whole, with its one-off variants under a `▾`.
 *
 * `Řádek tabulky → Rozdělené tlačítko`, and `5d`, which draws what the panel is: *„Jednorázová
 * **výjimka**. **Volba** se nikam neukládá, pokud se nezaškrtne poslední řádek."* The panel
 * **chooses**, it does not act — its first row is drawn already picked out, and the act runs
 * when the left half is pressed. That is the whole difference between this and the row menu,
 * whose items each do something the moment they are clicked.
 *
 * ## Radios, so the choice survives having no script
 *
 * Each row is a `<label>` over a radio in the act's own form, which buys three things at once:
 * clicking anywhere on the row picks it, `:checked` draws the picked row without anybody
 * tracking it, and **the form submits the chosen variant whether or not this island ever
 * hydrates**. What hydration adds is the one thing CSS cannot reach backwards for — the left
 * half's words, which stand before the radios in the document.
 *
 * So with scripting off the act is still right and only its name lags behind the choice; the
 * design's *„Text tlačítka se mění, pozice a barva ne"* is kept by the island and the correct
 * act is kept by the markup.
 *
 * ## What it takes from the row menu, and what it refuses
 *
 * `data-menu` is the whole of the keyboard: the layout renders `MenuDismiss` once, and from
 * there this gets Escape, click-outside, and the arrows walking the panel — *„Klávesnice panelu
 * patří Menu řádku"*. Escape lands on the `<summary>`, which here **is** the arrow half.
 *
 * What it takes from the trigger depends on the tone. `Spouštěč menu` opens on
 * `--color-control-open`, and that token is a step *away* from a white secondary; on an accent
 * fill it would be a step *towards* it, so the primary's open arrow goes a step darker instead.
 *
 * ## Two tones, because a screen has one primary
 *
 * Where the screen already has its primary, the pair comes in the secondary tone —
 * `Řádek tabulky → Rozdělené tlačítko`: *„kde primary na obrazovce už stojí, má rozdělené tlačítko
 * secondary podobu"*. The band under the doklad's head is that place. The panel and the rows are
 * the same in both.
 */

interface SplitActionProps extends SerializableProps {
  /** The field the chosen variant travels in. */
  field: string
  /** The id of the form to submit, where the caller does not wrap this in one. */
  form?: string
  /** What the act's own button carries where the surface tells its intents apart. */
  intent?: { name: string; value: string }
  /** The accessible name of the arrow half — the panel has no visible one. */
  menuLabel: string
  /** Drawn last in the panel, under a rule. `5d`'s *Zapamatovat u odběratele*. */
  remember?: { label: string; name: string; value: string }
  /** `secondary` where the screen already carries its primary. */
  tone?: 'primary' | 'secondary'
  /** The acts, the first of which is what the button starts out saying. */
  variants: IssueVariantRow[]
}

const wrapStyle = css({
  alignItems: 'stretch',
  display: 'inline-flex',
})

/*
 * The seam is 1 px of whatever is behind, not a line: two fills with a gap between them. A border
 * would be a third colour to keep in step with the tone's hover and open states.
 */
const detailsStyle = css({
  marginLeft: '1px',
  position: 'relative',

  '& > summary': {
    listStyle: 'none',
  },

  '& > summary::-webkit-details-marker': {
    display: 'none',
  },
})

/*
 * The inner corners are square and the outer ones keep the button radius, so the pair reads as
 * one shape cut in two rather than as two buttons that happen to touch.
 *
 * Mixed after the tone on purpose: each `css({})` is its own cascade layer, so the tone's own
 * `border-radius` is beaten by order and not by specificity.
 */
const actStyle = css({
  borderBottomRightRadius: 0,
  borderTopRightRadius: 0,
})

const arrowStyle = css({
  borderBottomLeftRadius: 0,
  borderTopLeftRadius: 0,
  /* The caret is a mark, not a word — the smallest step on the ladder, which is what `5d`'s
     11 px stands for. `Tokeny` is the spec; a drawing's number is a stand-in for a step. */
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  padding: '0 10px',
})

/*
 * The open tint, written from the summary's own block for the same reason `openTriggerStyle` in
 * `row-actions.tsx` is: the tone paints `background` flat, and a rule on the `<details>` would
 * win or lose depending on which block the page emitted first.
 *
 * Border and background move together — the tone sets both, so tinting one would leave a ring of
 * the resting accent around a darker fill. Hover does not add itself on top and the arrow does
 * not turn: the tint and the open panel say it once each already.
 */
const openPrimaryStyle = css({
  '&:is(details[open] > *)': {
    background: 'var(--color-accent-700)',
    border: '1px solid var(--color-accent-700)',
  },
})

/* The secondary keeps its outline and takes the trigger's step, as `Spouštěč menu` does. */
const openSecondaryStyle = css({
  '&:is(details[open] > *)': {
    background: 'var(--color-control-open)',
  },
})

const TONES = {
  primary: { button: primaryButton, open: openPrimaryStyle },
  secondary: { button: secondaryButton, open: openSecondaryStyle },
}

/* Wider than a row's menu: these labels are whole sentences of an act, not verbs. `5d`. */
const panelStyle = css({ minWidth: '330px' })

const rowStyle = css({ display: 'block' })

/*
 * The control is real and only invisible: `display: none` would take it out of the tab order and
 * out of the arrow walk `Menu řádku` asks for, and then the panel would be reachable by pointer
 * alone. Clipped instead, which leaves it focusable.
 *
 * Both of its states are written from here, and neither is the island's to draw: `:checked` is
 * the row `5d` shows already picked out, and `:focus-visible` is the ring, moved onto the row
 * because that is the thing a reader can see. A sibling selector rather than `:has()` on the
 * label, since the input stands right before what it draws.
 */
const choiceStyle = css({
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  height: '1px',
  overflow: 'hidden',
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',

  '&:checked + span': {
    background: 'var(--color-surface-sunken)',
  },

  '&:focus-visible + span': focusRing['&:focus-visible'],
})

/* `5d` writes the resulting state beside the one act whose name does not imply it. */
const noteStyle = css({
  color: 'var(--color-ink-faint)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  marginLeft: '6px',
})

const rememberStyle = css({
  alignItems: 'center',
  cursor: 'pointer',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '8px',
  lineHeight: 'var(--line-height-xs)',
  padding: '7px 11px',
})

export const SplitAction = clientEntry(
  import.meta.url,
  function SplitAction(handle: Handle<SplitActionProps>) {
    /* What the left half says. The radios are the record of the choice — this is only the copy
       the button shows, which is why nothing reads it back. */
    let chosen = handle.props.variants[0]?.value ?? ''
    let isRedrawn = watchRedraw(handle.props.variants)

    /** The act's own button, named off `handle.id` so nothing has to be handed an id. */
    let actId = `${handle.id}-act`

    /**
     * What happens around a choice, once the choice itself has been recorded.
     *
     * A panel that stayed open would look like it had not taken the choice — closing on a click
     * *outside* is `MenuDismiss`'s job, but picking is the one gesture it cannot see, because it
     * happens inside the menu it would be closing.
     *
     * Focus then goes to the button, which is what makes the whole thing usable from the
     * keyboard: the panel only ever chooses, so after choosing there is exactly one thing left
     * to do and the hand should already be on it. It is moved for the mouse too — the ring is
     * `:focus-visible`, so a click leaves nothing drawn.
     */
    function settle(target: EventTarget | null): void {
      if (target instanceof Element) {
        let panel = target.closest('details')
        if (panel !== null) panel.open = false
      }

      document.getElementById(actId)?.focus()
    }

    return () => {
      let { field, form, intent, menuLabel, remember, tone = 'primary', variants } = handle.props
      /* A redraw may lead with another act — a customer picked on the form brings their delivery
         with them — and the radio this button submits must follow it. */
      if (isRedrawn(variants)) chosen = variants[0]?.value ?? ''
      let { button, open } = TONES[tone]
      let act = variants.find((variant) => variant.value === chosen) ?? variants[0]

      return (
        <div mix={wrapStyle}>
          <button
            form={form}
            id={actId}
            mix={[button, actStyle]}
            name={intent?.name}
            type="submit"
            value={intent?.value}
          >
            {act?.label}
          </button>

          <details data-menu mix={detailsStyle}>
            <summary aria-label={menuLabel} mix={[button, arrowStyle, open]}>
              <span aria-hidden="true">▾</span>
            </summary>

            <div mix={[menuPanel, panelStyle]}>
              {variants.map((variant, index) => (
                <>
                  {/* `5d` rules off the last act from the three above it: they say where they
                      land, and it says what it leaves behind. */}
                  {index === variants.length - 1 ? <Divider spacing="tight" /> : null}
                  <label key={variant.value} mix={rowStyle}>
                    <input
                      checked={variant.value === chosen}
                      form={form}
                      mix={[
                        choiceStyle,
                        on('change', (event) => {
                          chosen = variant.value
                          handle.update()
                          settle(event.target)
                        }),
                        /*
                         * Enter and Space take the row here rather than leaving it to the
                         * browser, which would do two different wrong things: Enter submits the
                         * form around it — implicit submission fires from any control in one —
                         * so a keyboard reader walking the panel would issue the invoice on the
                         * way past, and Space would check the row and leave the panel standing
                         * open with the hand still in it.
                         */
                        on('keydown', (event) => {
                          if (event.key !== 'Enter' && event.key !== ' ') return

                          event.preventDefault()
                          chosen = variant.value
                          handle.update()
                          settle(event.target)
                        }),
                      ]}
                      name={field}
                      type="radio"
                      value={variant.value}
                    />
                    <span mix={menuItem}>
                      {variant.label}
                      {variant.note === undefined ? null : (
                        <span mix={noteStyle}>{variant.note}</span>
                      )}
                    </span>
                  </label>
                </>
              ))}

              {remember === undefined ? null : (
                <>
                  <Divider spacing="tight" />
                  <label mix={rememberStyle}>
                    <input
                      form={form}
                      name={remember.name}
                      type="checkbox"
                      value={remember.value}
                    />
                    {remember.label}
                  </label>
                </>
              )}
            </div>
          </details>
        </div>
      )
    }
  },
)
