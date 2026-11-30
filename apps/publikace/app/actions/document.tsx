import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { ImportMap } from 'remix/component/server'

import { requestAssets } from '../assets.ts'
import { PageChangeWait } from '../ui/public/page-change-wait/component.tsx'

export type DocumentProps = {
  children?: RemixNode
  head?: RemixNode
  /** The page's own name; the app's name follows it. */
  title?: string
}

const APP_NAME = 'Publikace'

/*
 * The design system sets the colours and the face on its tokens but leaves `body` alone, so
 * the page ground and the type are said here once. The smoothing is the one the design canvas
 * draws with: on macOS the default renders Inter a step heavier than the drawings.
 */
const bodyStyle = css({
  background: 'var(--bg-primary)',
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  margin: 0,
  MozOsxFontSmoothing: 'grayscale',
  WebkitFontSmoothing: 'antialiased',
})

/**
 * The HTML shell of every page.
 *
 * The magazine's design system is the one stylesheet, from the copy in `app/ui/public/ds/`,
 * fonts included, so the page makes no request outside the app. Its roles are `light-dark()`
 * under `color-scheme: light dark`, so the page follows the system's light or dark mode; the
 * `color-scheme` meta lets the browser paint the canvas dark before the stylesheet arrives. The
 * wait of a page change (`32a`) stands first in `body` on every page, so the runtime keeps it
 * from one page to the next.
 */
export function Document(handle: Handle<DocumentProps>) {
  return () => {
    let { children, head, title } = handle.props
    let { scriptEntry, stylesheetHref } = requestAssets()
    let { href, importMap, preloads } = scriptEntry

    return (
      <html lang="cs">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="color-scheme" content="light dark" />
          <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
          <link rel="alternate icon" href="/favicon.ico" />
          <title>{title === undefined ? APP_NAME : `${title} · ${APP_NAME}`}</title>
          <link rel="stylesheet" href={stylesheetHref} />
          {head}
          <ImportMap value={importMap} />
          {preloads.map((preloadHref) => (
            <link key={preloadHref} rel="modulepreload" href={preloadHref} />
          ))}
          <script type="module" src={href}></script>
        </head>
        <body mix={bodyStyle}>
          <PageChangeWait />
          {children}
        </body>
      </html>
    )
  }
}
