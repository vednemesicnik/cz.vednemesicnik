import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { PANEL_GAP, createAnchoredPanel } from '../anchored-panel.ts'
import { type ButtonLook, buttonAttributes, buttonStyle } from '../button-style.ts'
import { Check } from '../check/component.tsx'
import { IconChevronDown } from '../icon-chevron-down/component.tsx'

/** How many variants one button can name; the design draws four at most. */
const MAX_VARIANTS = 8

export type SplitButtonVariant = {
  /** The act named whole, since the button says it once it is chosen: _Vystavit a odeslat_. */
  label: string
  /** What the act leaves behind, where its name does not say it: _— zůstane K odeslání_. */
  note?: string
  value: string
}

export type SplitButtonProps = Pick<ButtonLook, 'size' | 'tone'> & {
  /** The id of the form the button sends, where it stands outside it. */
  form?: string
  /** What the act's own button sends, where the form tells its buttons apart. */
  intent?: { name: string; value: string }
  /** Names the arrow half and the choice under it: _Jiný způsob vystavení_. */
  menuLabel: string
  /** The field the chosen variant is sent in. */
  name: string
  /**
   * Whose act it is, the invoice's or the customer's id, where the page can change to another's
   * without a whole new load: the choice is for once, so another record starts over.
   */
  recordKey?: string
  /** A box last in the panel, such as _Zapamatovat u odběratele_, which keeps the choice. */
  remember?: { label: string; name: string; value: string }
  /** `outline` where the screen already has its main button. */
  variant?: 'outline' | 'solid'
  /** The first one is chosen until the person picks another; a line may stand between two. */
  variants: readonly (SplitButtonVariant | { isSeparator: true })[]
}

/* The design system's `.vdm-split`; `buttonStyle` shapes the halves. */
const splitStyle = css({ display: 'inline-flex', position: 'relative' })

/* The seam is 1 px of what is behind, not a line. The panel stands below the whole button until the
   island places it, so the `<details>` is no box for it. */
const detailsStyle = css({ display: 'flex', marginLeft: '1px' })

/* The variant whose radio is checked, by its place in the list. */
const CHOSEN = Object.fromEntries(
  Array.from({ length: MAX_VARIANTS }, (_, index) => [
    `[data-split-button]:has([data-split-choice="${index}"]:checked) &[data-split-label="${index}"]`,
    { display: 'inline' },
  ]),
)

const actLabelStyle = css({ display: 'none', ...CHOSEN })

/* The surface of `.vdm-layer`, with the padding of a menu. */
const panelStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  maxWidth: 'calc(100vw - 32px)',
  minWidth: '260px',
  padding: '6px',
  position: 'absolute',
  right: 0,
  textAlign: 'left',
  top: `calc(100% + ${PANEL_GAP}px)`,
  width: 'max-content',
  zIndex: 'var(--z-nav-dropdown)',
})

/* Taller than the words beside it; without this the button would be taller than its neighbours. */
const arrowStyle = css({ marginBlock: '-2px' })

const choicesStyle = css({ border: 0, margin: 0, minWidth: 0, padding: 0 })

/* The design system's `.vdm-menu__item`, the chosen one on the surface of a highlighted row. */
const choiceStyle = css({
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  display: 'block',
  padding: '9px 12px',
  '&:hover': { backgroundColor: 'var(--bg-tertiary)' },
  '&:has(:checked)': { backgroundColor: 'var(--bg-accent)' },
  '&:has(:focus-visible)': {
    boxShadow: 'var(--focus-shadow)',
    position: 'relative',
    zIndex: 1,
  },
})

const noteStyle = css({ color: 'var(--text-tertiary)' })

/* The design system's `.vdm-divider--tight`. */
const dividerStyle = css({
  border: 0,
  borderTop: '1px solid var(--border)',
  height: 0,
  margin: '5px 0',
})

const rememberStyle = css({ padding: '7px 12px' })

/**
 * The design system's split button: an act with variants for once. The left half sends the form, the
 * right one opens the variants. The panel chooses and does nothing by itself: a variant is a radio
 * in the act's own form, so the choice is sent, and the left half says it, with no script. The
 * left half is what the person presses next, so a choice closes the panel and hands it the focus;
 * the arrow keys walk the variants with the panel open. Escape shuts it and returns to the arrow.
 *
 * A list of things that each happen at once is an `ActionMenu`, and a choice that stays on the page
 * a `SegmentedChoice`.
 */
export const SplitButton = clientEntry(
  import.meta.url,
  function SplitButton(handle: Handle<SplitButtonProps>) {
    let act: HTMLButtonElement | null = null
    let details: HTMLDetailsElement | null = null
    let root: HTMLElement | null = null
    let menu: HTMLElement | null = null
    let trigger: HTMLElement | null = null
    /* An arrow key checks the next radio with a click of its own, which is not the choice yet. */
    let isWalking = false
    let panel = createAnchoredPanel(handle, {
      anchor: () => root,
      details: () => details,
      panel: () => menu,
      root: () => details,
      trigger: () => trigger,
    })

    function settle(): void {
      panel.close(false)
      act?.focus()
    }

    return () => {
      let { form, intent, menuLabel, name, recordKey, remember } = handle.props
      let { size, tone, variant, variants } = handle.props
      let look = buttonAttributes({ size, tone, variant })
      let acts = variants.filter((item) => 'value' in item)
      if (acts.length > MAX_VARIANTS)
        throw new Error(`SplitButton has over ${MAX_VARIANTS} variants`)
      /* Another offer or another record starts over with its first variant and an empty box. */
      let offerKey = JSON.stringify([recordKey, ...acts.map((item) => item.value)])

      return (
        <span
          data-split-button=""
          mix={[
            splitStyle,
            ref((node) => {
              root = node as HTMLElement
            }),
          ]}
        >
          <button
            {...look}
            form={form}
            mix={[
              buttonStyle,
              ref((node) => {
                act = node as HTMLButtonElement
              }),
            ]}
            name={intent?.name}
            type="submit"
            value={intent?.value}
          >
            {acts.map((item, index) => (
              <span data-split-label={index} key={item.value} mix={actLabelStyle}>
                {item.label}
              </span>
            ))}
          </button>
          <details
            data-split-menu=""
            mix={[
              detailsStyle,
              on('focusout', (event) => panel.onFocusout(event)),
              on('keydown', (event) => panel.onKeydown(event)),
              on('toggle', (event) => panel.onToggle(event)),
              ref((node) => {
                details = node as HTMLDetailsElement
              }),
            ]}
            /* Never `false`: hydrating would shut a `<details>` the browser opened before. */
            open={panel.isOpen() || undefined}
          >
            <summary
              aria-label={menuLabel}
              {...look}
              mix={[
                buttonStyle,
                on('click', (event) => panel.onTriggerClick(event)),
                ref((node) => {
                  trigger = node as HTMLElement
                }),
              ]}
            >
              <IconChevronDown mix={arrowStyle} size={size === 'sm' ? 16 : 20} />
            </summary>
            <div
              mix={[
                panelStyle,
                on('keydown', (event) => {
                  isWalking = event.key.startsWith('Arrow')
                  /* Taken, since Enter in a form's field sends the form. */
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  settle()
                }),
                on('pointerdown', () => {
                  isWalking = false
                }),
                ref((node) => {
                  menu = node as HTMLElement
                }),
              ]}
              style={panel.style()}
            >
              <div key={offerKey}>
                <fieldset aria-label={menuLabel} mix={choicesStyle}>
                  {variants.map((item, position) => {
                    if ('isSeparator' in item)
                      return <hr key={`line-${position}`} mix={dividerStyle} />
                    let index = acts.indexOf(item)
                    return (
                      <label key={item.value} mix={choiceStyle}>
                        <input
                          class="vdm-sr-only"
                          data-split-choice={index}
                          defaultChecked={index === 0}
                          form={form}
                          mix={on('click', () => {
                            if (!isWalking) settle()
                          })}
                          name={name}
                          type="radio"
                          value={item.value}
                        />
                        {item.label}
                        {item.note === undefined ? null : <span mix={noteStyle}> {item.note}</span>}
                      </label>
                    )
                  })}
                </fieldset>
                {remember === undefined ? null : (
                  <>
                    <hr mix={dividerStyle} />
                    <div mix={rememberStyle}>
                      <Check form={form} name={remember.name} value={remember.value}>
                        {remember.label}
                      </Check>
                    </div>
                  </>
                )}
              </div>
            </div>
          </details>
        </span>
      )
    }
  },
)
