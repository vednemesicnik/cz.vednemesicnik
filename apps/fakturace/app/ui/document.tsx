import { getContext } from 'remix/middleware/async-context'
import { unsafeHTML } from 'remix/component'
import type { Handle, RemixNode } from 'remix/component'
import { ImportMap } from 'remix/component/server'

import { requestAssets } from '../assets.ts'
import { Theme } from './theme.ts'
import { APP_TOKENS_CSS } from './tokens.ts'

export type DocumentProps = {
  children?: RemixNode
  head?: RemixNode
  title?: string
}

const APP_NAME = 'Faktury Vedneměsíčník'

/**
 * The HTML shell. `css({})` mixins used anywhere in the tree are collected
 * during SSR and emitted as a single <style> in <head>, so the only stylesheets
 * this file adds by hand are the two token sheets.
 *
 * ## The theme
 *
 * Read from the request rather than taken as a prop, for the reason `CsrfField`
 * gives: the alternative is threading it from every controller through every page,
 * and the first one that forgot would render the wrong colours.
 *
 * `undefined` writes **no attribute**, and that absence is the third choice — with
 * none, `:root { color-scheme: light dark }` in the token sheet follows the operating
 * system, and follows it live. So the switch needs no media query and no script, and
 * the sign-in page gets the preference without knowing anything about it.
 */
export function Document(handle: Handle<DocumentProps>) {
  return () => {
    let { children, head, title } = handle.props
    let theme = getContext().get(Theme)
    let { scriptEntry, stylesheetHref } = requestAssets()

    return (
      <html data-theme={theme} lang="cs">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
          <title>{title === undefined ? APP_NAME : `${title} · ${APP_NAME}`}</title>
          {/*
            Inter is what the design is drawn in, and the weights it uses are 400,
            500 and 600. It is the app's one external request; `display=swap` and
            the system-ui fallback in `--font` mean a blocked or slow fonts.googleapis
            .com costs nothing but the typeface. Self-hosting it under /assets is the
            obvious next step if this app ever has to run without the open internet.
          */}
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link crossOrigin="anonymous" rel="preconnect" href="https://fonts.gstatic.com" />
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap"
          />
          {/* The shared design system's tokens and fonts, for the parts of it a page draws inside
              `SharedLook`. Before the app's own sheet, whose values win for everything else. */}
          <link rel="stylesheet" href={stylesheetHref} />
          <style innerHTML={unsafeHTML(APP_TOKENS_CSS)} />
          {/* One map for the whole page: the renderer merges every island's mappings into it. */}
          <ImportMap value={scriptEntry.importMap} />
          {head}
        </head>
        <body>
          {children}
          <script type="module" src={scriptEntry.href} />
        </body>
      </html>
    )
  }
}
