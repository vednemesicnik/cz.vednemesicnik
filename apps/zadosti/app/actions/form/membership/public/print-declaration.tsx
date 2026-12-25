import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type PrintDeclarationProps = {
  /** The declaration's own address. */
  href: string
  /** New with every page drawn, so the sheet is loaded anew after the details were corrected. */
  revision: string
}

const LABEL = tied`Vytisknout prohlášení`

/* Out of sight but laid out: a browser prints nothing of a frame that is not displayed. */
const frameStyle = css({
  border: 0,
  height: '1px',
  opacity: 0,
  pointerEvents: 'none',
  position: 'fixed',
  width: '1px',
})

/* A box of no size of its own, so only its button is laid out. */
const slotStyle = css({ display: 'contents' })

/**
 * _Vytisknout prohlášení_ (`10t`): prints the sheet alone, never the page around it, and takes
 * Ctrl+P and ⌘P for it. Pressed before the sheet is loaded, it prints once it is. Without script
 * it is a link to the sheet, which the browser prints as any page.
 */
export const PrintDeclaration = clientEntry(
  import.meta.url,
  function PrintDeclaration(handle: Handle<PrintDeclarationProps>) {
    let frame: HTMLIFrameElement | null = null
    let isAsked = false
    let isLoaded = false
    let isRunning = false
    let shownRevision = handle.props.revision

    function print(): void {
      if (!isLoaded) {
        isAsked = true
        return
      }
      isAsked = false
      frame?.contentWindow?.print()
    }

    function start(): void {
      if (isRunning) return
      isRunning = true
      document.addEventListener(
        'keydown',
        (event) => {
          let isPrint =
            (event.metaKey || event.ctrlKey) &&
            !event.altKey &&
            !event.shiftKey &&
            event.key.toLowerCase() === 'p'
          if (!isPrint) return
          event.preventDefault()
          print()
        },
        { signal: handle.signal },
      )
      handle.update()
    }

    return () => {
      let { href, revision } = handle.props
      if (revision !== shownRevision) {
        shownRevision = revision
        isLoaded = false
      }

      return (
        <div mix={[slotStyle, ref(() => handle.queueTask(start))]}>
          {isRunning ? (
            <>
              <Button mix={on('click', print)} type="button" variant="outline">
                {LABEL}
              </Button>
              <iframe
                aria-hidden="true"
                key={revision}
                mix={[
                  frameStyle,
                  on('load', () => {
                    isLoaded = true
                    if (isAsked) print()
                  }),
                  ref((node) => {
                    frame = node as HTMLIFrameElement
                  }),
                ]}
                sandbox="allow-same-origin allow-modals"
                src={href}
                tabIndex={-1}
                title={tied`Prohlášení`}
              />
            </>
          ) : (
            <ButtonLink href={href} variant="outline">
              {LABEL}
            </ButtonLink>
          )}
        </div>
      )
    }
  },
)
