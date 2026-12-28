import type { Handle } from 'remix/component'
import { css, unsafeHTML } from 'remix/component'

import { SHEET_FRAME_ID } from './public/sheet-frame-id.ts'

/**
 * The window the invoice hangs in: an `<iframe>` holding the sheet as its own document.
 *
 * The boundary is the point. The sheet is handed `--doc-*` and nothing else, so an app
 * token written into it resolves to nothing — not by discipline but because the property
 * does not exist in that document. Everything around the paper therefore belongs out
 * here, where it is ordinary app: the desk, the shadow, the scale and the page seam. See
 * `02 Zkouška tvar a doklad - doklad.dc.html` 06 and `27 Doklad.dc.html` 6a–6c.
 *
 * `srcdoc` rather than `src` because no route serves the sheet on its own: the document
 * arrives inside the one response that renders the screen, which also spares the browser
 * a second round trip for a document the server has already built.
 *
 * There is no `allow-scripts`, so the document that becomes a PDF cannot carry behaviour
 * even by accident. `allow-same-origin` and `allow-modals` are what leave
 * `contentWindow.print()` able to open the print dialog from the button beside this.
 *
 * ## Server-rendered, deliberately
 *
 * Nothing here reacts to anything: the page count arrives from `paginateSheet`, which had to
 * work it out to render the document at all. Hydrating it would serialize the whole sheet a
 * second time into the page — a third of the response — so that a component with no
 * behaviour could wake up. The one piece of browser behaviour on this screen is printing,
 * and that lives in `public/print-sheet-button.tsx`, which finds this frame by its id.
 */

/**
 * The scale the sheet is looked at, fixed rather than offered as a control.
 *
 * A4 at 100 % is 794 px and this screen has no left panel to give the width back, but a
 * laptop still has to fit the page, its shadow and a scrollbar. Whether this becomes a
 * control, and where it would live on the bar, is open.
 */
const ZOOM = 0.92

/*
 * The desk is this screen's `<main>`: the paper is what the screen is for, and everything
 * else on it — the trail, the name, the acts — is the bar above.
 *
 * The landmark sits here rather than as a wrapper around `<SheetFrame>` at the call site,
 * which would put a second box around the one this component already draws. Knowing which
 * page it is on is allowed: it has one caller and lives beside that caller's controller,
 * not in `app/ui/`. This screen has no `Layout`, so nothing else claims the element.
 */
const deskStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexDirection: 'column',
  padding: '16px 24px 24px',

  /* For a stray Ctrl+P, which prints this page rather than the frame's. The button is
     the way that works, and it does not go through any of this. */
  '@media print': {
    padding: 0,
  },
})

/*
 * The shadow the design puts under the paper lives here rather than on the paper, because
 * a shadow written into the document would print. Same for the desk it lies on: the two
 * are the app's surface pair, `--color-surface` under `--color-surface-raised`, which is
 * how every other screen separates a plane from its chrome.
 */
const frameStyle = css({
  boxShadow: 'var(--shadow-lg)',
  position: 'relative',

  '@media print': {
    boxShadow: 'none',
  },
})

/*
 * Scaled with a transform, not `zoom`: `zoom` would divide the frame's inner viewport and
 * the document would lay itself out to a different width. The sheet has to stay 1:1 A4,
 * because it is the thing that prints.
 */
const sheetStyle = css({
  border: 0,
  display: 'block',
  transform: `scale(${ZOOM})`,
  transformOrigin: 'top left',
  width: '210mm',
})

/* Drawn over the frame, never inside it — one iframe holds the whole document, so a rule
   drawn in there would be a rule in the PDF. */
const seamStyle = css({
  borderTop: '1px dashed var(--color-divider)',
  left: 0,
  position: 'absolute',
  right: 0,
})

const seamLabelStyle = css({
  color: 'var(--color-ink-faint)',
  fontFamily: 'var(--font-mono)',
  fontSize: 'var(--font-size-3xs)',
  lineHeight: 'var(--line-height-3xs)',
  position: 'absolute',
  right: '9px',
  top: '6px',
})

type SheetFrameProps = {
  /**
   * How many sheets the document is, which the frame is told rather than left to work out.
   * `paginateSheet` decided it in order to render the document at all, so measuring the
   * frame afterwards would be asking a second time — and asking in a way that needs
   * JavaScript, leaves the first paint a page short, and reads a height the sandbox is only
   * incidentally willing to expose.
   */
  pages: number
  /** The sheet's whole document, escaped once by the renderer as it lands in `srcdoc`. */
  sheetHtml: string
}

export function SheetFrame(handle: Handle<SheetFrameProps>) {
  return () => {
    let { pages, sheetHtml } = handle.props
    let height = `calc(297mm * ${pages})`

    return (
      <main mix={deskStyle}>
        <div
          mix={frameStyle}
          style={{ height: `calc(${height} * ${ZOOM})`, width: `calc(210mm * ${ZOOM})` }}
        >
          <iframe
            id={SHEET_FRAME_ID}
            mix={sheetStyle}
            sandbox="allow-same-origin allow-modals"
            srcdoc={unsafeHTML(sheetHtml)}
            style={{ height }}
            title="Náhled faktury"
          />
          {Array.from({ length: pages - 1 }, (_, index) => (
            <div
              aria-hidden="true"
              key={index}
              mix={seamStyle}
              style={{ top: `calc(297mm * ${index + 1} * ${ZOOM})` }}
            >
              <span mix={seamLabelStyle}>zlom stran</span>
            </div>
          ))}
        </div>
      </main>
    )
  }
}
