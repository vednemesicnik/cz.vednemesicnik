import type { AssetServer } from 'remix/assets'
import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { ImportMap } from 'remix/component/server'

/**
 * What the page links to: the app's `requestAssets()` result, of which the shell reads only
 * these two. Handed in by the app, because this package does not depend on the server kit that
 * keeps them on the request.
 */
export type DocumentAssets = {
  scriptEntry: Awaited<ReturnType<AssetServer['getScriptEntry']>>
  stylesheetHref: string
}

export type DocumentProps = {
  /** The app's name, after the page's own in the tab: _Publikace_, _Žádosti_. */
  appName: string
  assets: DocumentAssets
  children?: RemixNode
  /** Further elements of `head`, after the stylesheet: a page's `robots` and Open Graph. */
  head?: RemixNode
  /** The page's own name; the app's name follows it. */
  title?: string
}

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
 * The HTML shell of every page of the Remix apps.
 *
 * The one stylesheet is `packages/ui/public/styles.css`: the design system's tokens and fonts from
 * the copy in `packages/ui/ds/`, so the page makes no request outside the app; the components
 * carry their own styles. The roles are `light-dark()` under `color-scheme: light dark`, so the
 * page follows the system's light or dark mode; the `color-scheme` meta lets the browser paint
 * the canvas dark before the stylesheet arrives.
 */
export function Document(handle: Handle<DocumentProps>) {
  return () => {
    let { appName, assets, children, head, title } = handle.props
    let { href, importMap, preloads } = assets.scriptEntry

    return (
      <html lang="cs">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="color-scheme" content="light dark" />
          <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
          <link rel="alternate icon" href="/favicon.ico" />
          <title>{title === undefined ? appName : `${title} · ${appName}`}</title>
          <link rel="stylesheet" href={assets.stylesheetHref} />
          {head}
          <ImportMap value={importMap} />
          {preloads.map((preloadHref) => (
            <link key={preloadHref} rel="modulepreload" href={preloadHref} />
          ))}
          <script type="module" src={href}></script>
        </head>
        <body mix={bodyStyle}>{children}</body>
      </html>
    )
  }
}
