import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { buttonAttributes, buttonStyle } from '../button-style.ts'
import { CopyButtonFace } from '../copy-button-face/component.tsx'
import { copyReport, createCopying } from '../copying.ts'
import { Link } from '../link/component.tsx'

export type CopyButtonProps = {
  /** Where the value leads when it is a link too: `tel:` for a number, `mailto:` for an address. */
  href?: string
  /** A link or a code, shown in a monospace face that breaks anywhere (`12c`). */
  isCode?: boolean
  /** Focused on arrival: the link of a fresh issue or a renewed one (`12c`, `02d`). */
  isFocused?: boolean
  /** The value as the page shows it, which may be shorter than what is copied. */
  shown: string
  value: string
}

const LABEL = 'Kopírovat'

/* The design system's `.vdm-copybutton`: the value and its button in a row that wraps. The
   button takes its look from `buttonStyle`, which reads `data-copy-button`. */
const rowStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: '8px',
  maxWidth: '100%',
  textAlign: 'start',
  verticalAlign: 'middle',
  /* A `SoloCard` centres what it holds. */
  '[data-solo-card] &': { justifyContent: 'center' },
  /* In a `SendLinkRow` the value and the button are items of that row, beside _Sdílet_. */
  '[data-send-link-row] > &': { display: 'contents' },
})

/* `.vdm-copybutton__value`; a link or a code in a monospace face that breaks anywhere (`12c`). */
const valueStyle = css({
  minWidth: 0,
  userSelect: 'text',
  '[data-code] > &': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: '13px',
    overflowWrap: 'anywhere',
  },
})

/* `.vdm-copybutton__failed`: the clipboard refused, grey, not an error, from the value's first
   character (17b). */
const failedStyle = css({
  color: 'var(--text-secondary)',
  display: 'block',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  fontVariantNumeric: 'normal',
  fontWeight: 'var(--font-weight-regular)',
  letterSpacing: 'normal',
  lineHeight: 1.5,
  marginBlockStart: '4px',
  textAlign: 'start',
  wordBreak: 'normal',
  '[data-solo-card] &': { textAlign: 'center' },
  /* The last line of a `SendLinkRow`, whose gap is above it already. */
  '[data-send-link-row] > &': { flex: '1 0 100%', marginBlockStart: '-4px', order: 1 },
})

/**
 * The design system's `CopyButton` with its value (4c4ynjih): the value as plain text, or as a link
 * where it leads somewhere, and an outline button beside it, in a row that wraps. After a copy a
 * check and _Zkopírováno_ for 2 s, both states in one cell each, so the width never changes. When
 * the clipboard refuses, the value is selected and a sentence under the row says how to copy it by
 * hand.
 */
export const CopyButton = clientEntry(
  import.meta.url,
  function CopyButton(handle: Handle<CopyButtonProps>) {
    let button: HTMLButtonElement | null = null
    let valueNode: HTMLElement | null = null
    let copying = createCopying(handle, {
      button: () => button,
      shown: () => valueNode,
      value: () => handle.props.value,
    })

    return () => {
      let { href, isCode = false, isFocused = false, shown, value } = handle.props
      let status = copying.status()
      let isFailed = status === 'fine' || status === 'touch'

      return (
        <>
          <span data-code={isCode ? '' : undefined} data-copy-button="" mix={rowStyle}>
            <span
              mix={[
                valueStyle,
                ref((node) => {
                  valueNode = node as HTMLElement
                }),
              ]}
            >
              {href === undefined ? shown : <Link href={href}>{shown}</Link>}
            </span>
            <button
              autofocus={isFocused ? true : undefined}
              {...buttonAttributes({ size: 'sm', variant: 'outline' })}
              mix={[
                buttonStyle,
                on('click', () => void copying.copy()),
                ref((node) => {
                  button = node as HTMLButtonElement
                  if (isFocused) button.focus()
                }),
              ]}
              type="button"
            >
              <span class="vdm-sr-only">{`${LABEL} ${value}`}</span>
              <CopyButtonFace isCopied={status === 'copied'} label={LABEL} />
            </button>
          </span>
          <span
            class={isFailed ? undefined : 'vdm-sr-only'}
            mix={isFailed ? failedStyle : null}
            role="status"
          >
            {copyReport(status)}
          </span>
        </>
      )
    }
  },
)
