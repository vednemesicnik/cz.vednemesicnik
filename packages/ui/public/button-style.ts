import { type MixValue, css } from 'remix/component'

/** How a button is drawn: a filled shape, a 2px line, or neither. */
export type ButtonVariant = 'ghost' | 'outline' | 'solid'

/**
 * A button's colour, which every variant takes. `danger` is for an action that removes
 * or refuses what exists outside the form being filled: access, a request, a record.
 */
export type ButtonTone = 'danger' | 'neutral' | 'primary' | 'secondary'

export type ButtonSize = 'lg' | 'md' | 'sm'

export type ButtonLook = {
  /** The one action that ends a single-column form or page spans the column (fvdpd3ps). */
  isFullWidth?: boolean
  size?: ButtonSize
  /** `primary` for a solid, `neutral` for an outline or a ghost, unless given. */
  tone?: ButtonTone
  /** `solid` unless given. */
  variant?: ButtonVariant
}

/**
 * The data attributes `buttonStyle` reads, with the defaults resolved, for every element the
 * package draws as a button: a button, a link, a label's face, a menu's trigger.
 */
export function buttonAttributes(look: ButtonLook) {
  let { isFullWidth = false, size = 'md', variant = 'solid' } = look
  let tone = look.tone ?? (variant === 'solid' ? 'primary' : 'neutral')
  return {
    'data-full-width': isFullWidth ? '' : undefined,
    'data-size': size,
    'data-tone': tone,
    'data-variant': variant,
  }
}

/**
 * `buttonStyle` beside the caller's own `mix`: an island's `on()` and `ref()`, or a `css()` that
 * sets only what `buttonStyle` leaves alone (a margin, a placement). Two `css()` on one element
 * rank by which the page inserted first, so a text size or a padding goes through `size`.
 */
export function withButtonStyle<node extends Element>(
  mix: MixValue<node> | undefined,
): MixValue<node> {
  if (mix === undefined) return [buttonStyle]
  return [buttonStyle, ...(Array.isArray(mix) ? mix : [mix])]
}

/* The tone sets the colours and the variant reads them. */
const tones = {
  danger: {
    '--vdm-btn-fill': 'var(--danger)',
    '--vdm-btn-fill-active': 'var(--danger-active)',
    '--vdm-btn-fill-hover': 'var(--danger-hover)',
    '--vdm-btn-focus': 'var(--focus-shadow-danger)',
    '--vdm-btn-ink': 'var(--error-text)',
    '--vdm-btn-ink-quiet': 'var(--error-text)',
    '--vdm-btn-line': 'var(--danger)',
    '--vdm-btn-line-hover': 'var(--danger-hover)',
    '--vdm-btn-on-fill': 'var(--danger-text)',
    '--vdm-btn-tint': 'var(--error-bg)',
  },
  neutral: {
    '--vdm-btn-fill': 'var(--neutral)',
    '--vdm-btn-fill-active': 'var(--neutral-active)',
    '--vdm-btn-fill-hover': 'var(--neutral-hover)',
    '--vdm-btn-ink': 'var(--text-primary)',
    '--vdm-btn-ink-quiet': 'var(--text-secondary)',
    '--vdm-btn-line': 'var(--border)',
    '--vdm-btn-line-hover': 'var(--border-accent)',
    '--vdm-btn-on-fill': 'var(--text-primary)',
    '--vdm-btn-tint': 'var(--bg-accent)',
  },
  primary: {
    '--vdm-btn-fill': 'var(--primary)',
    '--vdm-btn-fill-active': 'var(--primary-active)',
    '--vdm-btn-fill-hover': 'var(--primary-hover)',
    '--vdm-btn-ink': 'var(--link-strong)',
    '--vdm-btn-ink-quiet': 'var(--link-strong)',
    '--vdm-btn-line': 'var(--primary)',
    '--vdm-btn-line-hover': 'var(--primary-hover)',
    '--vdm-btn-on-fill': 'var(--text-on-accent)',
    '--vdm-btn-tint': 'var(--bg-accent)',
  },
  secondary: {
    '--vdm-btn-fill': 'var(--secondary)',
    '--vdm-btn-fill-active': 'var(--secondary-active)',
    '--vdm-btn-fill-hover': 'var(--secondary-hover)',
    '--vdm-btn-ink': 'var(--state-pending-text)',
    '--vdm-btn-ink-quiet': 'var(--state-pending-text)',
    '--vdm-btn-line': 'var(--secondary-active)',
    '--vdm-btn-line-hover': 'var(--state-pending-text)',
    '--vdm-btn-on-fill': 'var(--text-on-secondary)',
    '--vdm-btn-tint': 'var(--secondary-light)',
  },
}

/* A pointer over it, or its menu open, by `aria-expanded`, as the `<summary>` of an open
   `<details>` or as the trigger of a `Popover`, whose state the browser puts in no attribute:
   separate selectors, so each keeps its own weight. */
const OUTLINE_ACTIVE =
  '&:hover:not(:disabled):not([aria-disabled="true"]):not(:focus-visible)[data-variant="outline"], &[aria-expanded="true"][data-variant="outline"], details[open] > &[data-variant="outline"], [data-popover]:has(> :popover-open) &[data-popover-trigger][data-variant="outline"]'
const GHOST_ACTIVE =
  '&:hover:not(:disabled):not([aria-disabled="true"]):not(:focus-visible)[data-variant="ghost"], &[aria-expanded="true"][data-variant="ghost"], details[open] > &[data-variant="ghost"], [data-popover]:has(> :popover-open) &[data-popover-trigger][data-variant="ghost"]'

/**
 * The design system's `Button` (`.vdm-btn` in `ds/components/bundle.css`), read from the attributes
 * `buttonAttributes` writes. Every variant carries the 2px border, taken out of the padding, so
 * each size has one height in every variant (zf1nry4o); a label never wraps (w3nb7rq2).
 */
export const buttonStyle = css({
  alignItems: 'center',
  border: '2px solid transparent',
  borderRadius: 'var(--radius-lg)',
  cursor: 'pointer',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  gap: '8px',
  justifyContent: 'center',
  lineHeight: 1,
  paddingBlock: '10px',
  paddingInline: '22px',
  textDecoration: 'none',
  transition:
    'background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast), box-shadow var(--transition-fast), transform var(--transition-fast)',
  userSelect: 'none',
  whiteSpace: 'nowrap',

  '&[data-tone="danger"]': tones.danger,
  '&[data-tone="neutral"]': tones.neutral,
  '&[data-tone="primary"]': tones.primary,
  '&[data-tone="secondary"]': tones.secondary,

  '&[data-variant="solid"]': {
    backgroundColor: 'var(--vdm-btn-fill)',
    color: 'var(--vdm-btn-on-fill)',
    '&:hover:not(:disabled):not([aria-disabled="true"]):not(:focus-visible)': {
      backgroundColor: 'var(--vdm-btn-fill-hover)',
    },
    '&:active:not(:disabled):not([aria-disabled="true"])': {
      backgroundColor: 'var(--vdm-btn-fill-active)',
    },
  },
  '&[data-variant="outline"]': {
    backgroundColor: 'transparent',
    borderColor: 'var(--vdm-btn-line)',
    color: 'var(--vdm-btn-ink)',
  },
  /* On the tint of a Callout, a SelectionBar or of what just changed an outline stands on the page's colour; a
     neutral one takes the line drawn for a tint. Hover wins both, an open menu the background only. */
  ':is([data-callout], [data-changed], [data-selection-bar]) &[data-variant="outline"]': {
    backgroundColor: 'var(--bg-primary)',
  },
  ':is([data-callout], [data-changed], [data-selection-bar]) &[data-variant="outline"][data-tone="neutral"]':
    {
      borderColor: 'var(--border-on-tint)',
    },
  [OUTLINE_ACTIVE]: {
    backgroundColor: 'var(--vdm-btn-tint)',
    borderColor: 'var(--vdm-btn-line-hover)',
  },
  '&[data-variant="ghost"]': {
    backgroundColor: 'transparent',
    color: 'var(--vdm-btn-ink-quiet)',
  },
  [GHOST_ACTIVE]: {
    backgroundColor: 'var(--bg-tertiary)',
    color: 'var(--vdm-btn-ink)',
  },

  /* What the spinner of a wait that keeps the label stands at the edge of. */
  '&[data-label-kept]': { position: 'relative' },

  '&:active:not(:disabled):not([aria-disabled="true"])': { transform: 'scale(0.98)' },
  '&:disabled': { cursor: 'not-allowed', opacity: 0.5 },
  /* A button that stays in the tab order while it can do nothing, such as _Výš_ of the first
     item, so focus is not lost when the item reaches the end. */
  '&[aria-disabled="true"]': { cursor: 'not-allowed', opacity: 0.5 },
  '&:focus-visible': { boxShadow: 'var(--vdm-btn-focus, var(--focus-shadow))', outline: 'none' },

  '&[data-size="sm"]': {
    fontSize: 'var(--font-size-sm)',
    paddingBlock: '6px',
    paddingInline: '14px',
  },
  '&[data-size="lg"]': {
    fontSize: 'var(--font-size-lg)',
    paddingBlock: '14px',
    paddingInline: '30px',
  },
  /* The actions of a `SoloCard` span it, but those inside a Callout (wrwd8vx1) and the button of a
     value to copy, which stands beside it. */
  '&[data-full-width], [data-solo-card] &:not([data-callout] *, [data-copy-button] *)': {
    boxSizing: 'border-box',
    width: '100%',
  },
  /* Where a `SoloCard` has no frame, a link standing on its own is a 44 px target (np5evn40),
     a link drawn as a button too. */
  '@media (max-width: 767.98px)': {
    '[data-solo-card] &:is(a):not(:is(p, span) *)': { minHeight: '44px' },
    /* The buttons of a `TaskCard` (`.vdm-taskcard__actions .vdm-btn`): a 44 px tap area that moves
       nothing. */
    '[data-task-card-actions] &': {
      position: 'relative',
      '&::after': { content: '""', inset: '-9px 0', position: 'absolute' },
    },
  },
  /* _Menu_ at the end of the phone's top bar (`.vdm-topbar__menu`). */
  '[data-top-bar] > &': { marginLeft: 'auto' },
  /* `⋯` of an `ActionMenu` (`.vdm-actionmenu__trigger`): square, 40 px and 30 px in the small size, after
     the sizes so it outranks their padding. A `<summary>`, so without its disclosure marker, a
     block, so the `<details>` around it is no taller than it is, and its border inside the width,
     as a `<button>`'s is. */
  '[data-action-menu] > &': {
    boxSizing: 'border-box',
    display: 'flex',
    flexShrink: 0,
    fontWeight: 'var(--font-weight-bold)',
    letterSpacing: '0.05em',
    listStyle: 'none',
    paddingInline: 0,
    width: '40px',
    '&[data-size="sm"]': { width: '30px' },
    '&::-webkit-details-marker': { display: 'none' },
  },
  /* The halves of a `SplitButton` (`.vdm-split`): square where they meet, the arrow half narrow and
     as tall as the act, after the sizes so it outranks their padding. A solid one stays a step
     darker while its panel is open and the pointer is elsewhere. */
  '[data-split-button] > &': { borderEndEndRadius: 0, borderStartEndRadius: 0 },
  '[data-split-menu] > &': {
    borderEndStartRadius: 0,
    borderStartStartRadius: 0,
    listStyle: 'none',
    paddingInline: '10px',
    '&::-webkit-details-marker': { display: 'none' },
  },
  '[data-split-menu][open] > &[data-variant="solid"]': {
    backgroundColor: 'var(--vdm-btn-fill-active)',
  },
  /* _Na začátek_, _Výš_ and _Níž_ of an `OrderButton` (the canvas's `.ordbtn`, Portál's `15c`): square, 30 px
     in the small size, its arrow 16 px, after the sizes so it outranks their padding. */
  '&[data-order-button]': {
    boxSizing: 'border-box',
    flexShrink: 0,
    paddingInline: 0,
    width: '30px',
  },
  /* The cross of a `RepeatedRowRemove` (`.vdm-repeat__remove`): a 44 px square level with the
     row's fields, last in it whatever stands before, after the sizes so it outranks their
     padding. */
  '&[data-repeated-row-remove]': {
    boxSizing: 'border-box',
    gridColumn: '-2 / -1',
    gridRow: 1,
    height: '44px',
    paddingBlock: 0,
    paddingInline: 0,
    width: '44px',
  },
  /* The buttons of a `ListHeader` that wraps, narrower so that two share a row on a phone of 360 px
     (`.vdm-list-header--wrap`), after the sizes so it outranks their padding. */
  '[data-list-header][data-wraps] &[data-size="sm"]': {
    alignSelf: 'stretch',
    paddingInline: '12px',
  },
  /* The buttons of `RepeatedRows` that only a script answers. */
  '@media (scripting: none)': {
    '[data-repeated-rows][data-needs-script] &': { display: 'none' },
  },
  /* A `LinkRow`'s buttons on a touch screen: a 44 px tap area that moves nothing (Portál's
     `15d`). */
  '@media (pointer: coarse)': {
    '[data-link-row-actions] &': {
      position: 'relative',
      '&::after': {
        content: '""',
        insetBlock: 'min(0px, calc((100% - 44px) / 2))',
        insetInline: 0,
        position: 'absolute',
      },
    },
    /* The 14 px between the buttons of an `OrderRowMoves` hold the 7 px each takes over its edge. */
    '[data-order-row-moves] &': {
      position: 'relative',
      '&::after': { content: '""', inset: '-9px', position: 'absolute' },
    },
  },
  /* The page scrolls to the button with focus in it, and the neighbours of its moved row stay in sight. */
  '[data-order-row-moves] &': { scrollMarginBlock: '120px' },
  /* _Kopírovat_ of a `CopyButton` (`.vdm-copybutton__button`): it keeps the site's type wherever
     the value's box sets its own (15d, 28e, 29c), and its tap area is 44 px high without moving
     anything, the 8 px gap keeping it off the value (17b). The button of a `CopyLinkHeader` is the
     same one without a value beside it. */
  '[data-copy-button] > &, &[data-copy-link]': {
    flex: 'none',
    fontVariantNumeric: 'normal',
    letterSpacing: 'normal',
    position: 'relative',
    wordBreak: 'normal',
    '&::after': {
      content: '""',
      insetBlock: 'min(0px, calc((100% - 44px) / 2))',
      insetInline: 0,
      position: 'absolute',
    },
  },
})
