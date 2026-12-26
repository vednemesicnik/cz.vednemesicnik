import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { buttonAttributes, buttonStyle } from '../button-style.ts'
import { CopyButtonFace } from '../copy-button-face/component.tsx'
import { copyReport, createCopying, failedSentence } from '../copying.ts'
import { ListHeader } from '../list-header/component.tsx'
import { ListHeaderAction } from '../list-header-action/component.tsx'
import { PageTitle } from '../page-title/component.tsx'
import { ShareButton } from '../share-button/component.tsx'

export type CopyLinkHeaderProps = {
  /** The button's label, which names whose link it copies: _Kopírovat odkaz na formulář_. */
  label: string
  /** What _Sdílet_ shares, for a screen reader: _odkaz na formulář_. */
  shareAbout: string
  /** The message _Sdílet_ prefills, one sentence with the address. */
  shareText: string
  title: string
  /** The whole address, as it is copied and shown. */
  url: string
}

/* The design system's `.vdm-sendlink` with its `__row` alone. A script shows it only once the
   clipboard refused; without one it stands there from the start, instead of the button. */
const frameStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'none',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '4px',
  minWidth: 0,
  padding: '16px',
  '&[data-shown]': { display: 'flex' },
  '@media (scripting: none)': { display: 'flex' },
})

/* `.vdm-copybutton__value` in that row. */
const addressStyle = css({
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  fontSize: '13px',
  lineHeight: 1.5,
  overflowWrap: 'anywhere',
  userSelect: 'text',
  width: 'fit-content',
})

/* `.vdm-copybutton__failed` in that row. */
const failedStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
})

/** An address that may wrap before each slash of its path. */
function breaking(url: string) {
  let { origin } = new URL(url)
  return [
    origin,
    ...url
      .slice(origin.length)
      .split(/(?=\/)/)
      .map((part) => (
        <>
          <wbr />
          {part}
        </>
      )),
  ]
}

/**
 * The header of a list people come to for a public link (`24a`): the page's title and one outline
 * button that copies the address, with _Sdílet_ beside it on a phone. The address is permanent, so
 * nothing about it is set and the page does not show it, until the clipboard refuses: then it
 * stands under the header, selected, with how to copy it by hand (`24b`).
 */
export const CopyLinkHeader = clientEntry(
  import.meta.url,
  function CopyLinkHeader(handle: Handle<CopyLinkHeaderProps>) {
    let button: HTMLButtonElement | null = null
    let address: HTMLElement | null = null
    let copying = createCopying(handle, {
      button: () => button,
      shown: () => address,
      value: () => handle.props.url,
    })

    return () => {
      let { label, shareAbout, shareText, title, url } = handle.props
      let status = copying.status()
      let failed = failedSentence(status)

      return (
        <>
          <ListHeader isWrapping>
            <PageTitle>{title}</PageTitle>
            <ListHeaderAction needsScript>
              <button
                {...buttonAttributes({ size: 'sm', variant: 'outline' })}
                data-copy-link=""
                mix={[
                  buttonStyle,
                  on('click', () => void copying.copy()),
                  ref((node) => {
                    button = node as HTMLButtonElement
                  }),
                ]}
                type="button"
              >
                <span class="vdm-sr-only">{label}</span>
                <CopyButtonFace isCopied={status === 'copied'} label={label} />
              </button>
              <ShareButton about={shareAbout} isPlaceKept label="Sdílet" text={shareText} />
            </ListHeaderAction>
          </ListHeader>
          {/* Beside the frame, since a region that appears with its text is not read out. */}
          <span class="vdm-sr-only" role="status">
            {copyReport(status)}
          </span>
          <div data-shown={failed === '' ? undefined : ''} mix={frameStyle}>
            <span
              mix={[
                addressStyle,
                ref((node) => {
                  address = node as HTMLElement
                }),
              ]}
            >
              {breaking(url)}
            </span>
            {failed === '' ? null : (
              <span aria-hidden="true" mix={failedStyle}>
                {failed}
              </span>
            )}
          </div>
        </>
      )
    }
  },
)
