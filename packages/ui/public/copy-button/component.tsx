import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { buttonAttributes, buttonStyle } from '../button-style.ts'
import { tied } from '../typography.ts'

export type CopyButtonProps = {
  /** A link or a code, shown in a monospace face that breaks anywhere (`12c`). */
  isCode?: boolean
  /** Focused on arrival: the link of a fresh issue or a renewed one (`12c`, `02d`). */
  isFocused?: boolean
  /** The value as the page shows it, which may be shorter than what is copied. */
  shown: string
  value: string
}

const LABEL = 'Kopírovat'
const COPIED_LABEL = 'Zkopírováno'
const COPIED_MS = 2000

/* When the clipboard refuses, by pointer, as the design system words it for the administration
   (u7ok7g8f, uvjknd7d, zs8dklyw). */
const FAILED_FINE =
  'Zkopírujte označený text pomocí Ctrl+C, na Macu ⌘C — kopírování tlačítkem se nepodařilo.'
const FAILED_TOUCH = tied`Označte celý text a zkopírujte ho — kopírování tlačítkem se nepodařilo.`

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

/* `.vdm-copybutton__content`. */
const contentStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  gap: '8px',
  whiteSpace: 'nowrap',
})

/* `.vdm-copybutton__cell`: two states in one cell, the copy and the check icon, _Kopírovat_ and
   _Zkopírováno_; the cell is as wide as the longer. */
const cellStyle = css({ display: 'inline-grid', justifyItems: 'center' })

/* One state of a cell; `data-off` hides it (`.vdm-copybutton__off`). */
const stateStyle = css({
  gridArea: '1 / 1',
  '&[data-off]': { opacity: 0 },
})

const iconStyle = css({
  gridArea: '1 / 1',
  height: '16px',
  width: '16px',
  '&[data-off]': { opacity: 0 },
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
})

function CopyIcon(handle: Handle<{ isOff: boolean }>) {
  return () => (
    <svg
      aria-hidden="true"
      data-off={handle.props.isOff ? '' : undefined}
      fill="none"
      mix={iconStyle}
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2"
      viewBox="0 0 24 24"
    >
      <rect height="14" rx="2" ry="2" width="14" x="8" y="8" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  )
}

function CheckIcon(handle: Handle<{ isOff: boolean }>) {
  return () => (
    <svg
      aria-hidden="true"
      data-off={handle.props.isOff ? '' : undefined}
      fill="none"
      mix={iconStyle}
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2"
      viewBox="0 0 24 24"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

/**
 * The design system's `CopyButton` with its value (4c4ynjih): the value as plain text and an
 * outline button beside it, in a row that wraps. After a copy a check and _Zkopírováno_ for 2 s,
 * both states in one cell each, so the width never changes. When the clipboard refuses, the value
 * is selected and a sentence under the row says how to copy it by hand.
 */
export const CopyButton = clientEntry(
  import.meta.url,
  function CopyButton(handle: Handle<CopyButtonProps>) {
    let status: 'copied' | 'fine' | 'idle' | 'touch' = 'idle'
    let timer: ReturnType<typeof setTimeout> | undefined
    let button: HTMLButtonElement | null = null
    let valueNode: HTMLElement | null = null
    handle.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

    function selectValue(): void {
      let selection = window.getSelection()
      if (valueNode === null || selection === null) return
      button?.focus({ preventScroll: true })
      let range = document.createRange()
      range.selectNodeContents(valueNode)
      selection.removeAllRanges()
      selection.addRange(range)
    }

    async function copy(): Promise<void> {
      clearTimeout(timer)
      status = 'idle'
      try {
        await navigator.clipboard.writeText(handle.props.value)
      } catch {
        selectValue()
        status = window.matchMedia('(any-pointer: fine)').matches ? 'fine' : 'touch'
        handle.update()
        document.addEventListener(
          'copy',
          () => {
            status = 'idle'
            handle.update()
          },
          { once: true, signal: handle.signal },
        )
        return
      }
      status = 'copied'
      handle.update()
      timer = setTimeout(() => {
        status = 'idle'
        handle.update()
      }, COPIED_MS)
    }

    return () => {
      let { isCode = false, isFocused = false, shown, value } = handle.props
      let isCopied = status === 'copied'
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
              {shown}
            </span>
            <button
              autofocus={isFocused ? true : undefined}
              {...buttonAttributes({ size: 'sm', variant: 'outline' })}
              mix={[
                buttonStyle,
                on('click', () => void copy()),
                ref((node) => {
                  button = node as HTMLButtonElement
                  if (isFocused) button.focus()
                }),
              ]}
              type="button"
            >
              <span class="vdm-sr-only">{`${LABEL} ${value}`}</span>
              <span aria-hidden="true" mix={contentStyle}>
                <span mix={cellStyle}>
                  <CopyIcon isOff={isCopied} />
                  <CheckIcon isOff={!isCopied} />
                </span>
                <span mix={cellStyle}>
                  <span data-off={isCopied ? '' : undefined} mix={stateStyle}>
                    {LABEL}
                  </span>
                  <span data-off={isCopied ? undefined : ''} mix={stateStyle}>
                    {COPIED_LABEL}
                  </span>
                </span>
              </span>
            </button>
          </span>
          <span
            class={isFailed ? undefined : 'vdm-sr-only'}
            mix={isFailed ? failedStyle : null}
            role="status"
          >
            {isCopied
              ? COPIED_LABEL
              : status === 'fine'
                ? FAILED_FINE
                : isFailed
                  ? FAILED_TOUCH
                  : ''}
          </span>
        </>
      )
    }
  },
)
