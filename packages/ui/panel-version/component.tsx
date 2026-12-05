import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { NewTabMark } from '../public/new-tab-mark/component.tsx'
import { tied } from '../public/typography.ts'
import { type PanelVersionValue, versionLink } from './version-link.ts'

export type PanelVersionProps = {
  /** The build that runs, or `null` where production has no version to show. */
  version: PanelVersionValue | null
}

/* The line's own gap spaces the icon, as the design system draws it, so the mark's margin goes. */
const versionStyle = css({ '& svg': { marginLeft: 0 } })

/**
 * The design system's `.vdm-sidebar__version`, the last line of the panel's foot under _Odhlásit
 * se_ (2h61bu5l): _Verze ‹1.1.1›_ linking to the release's notes, or _Verze ‹commit›_ linking to
 * the commit when no tag stands for it, in a new tab; _Vývojové prostředí_ as plain text outside
 * production; nothing when production has no version.
 */
export function PanelVersion(handle: Handle<PanelVersionProps>) {
  return () => {
    let { version } = handle.props
    if (version === null) return null
    let link = versionLink(version)
    if (link === null) {
      return <span class="vdm-sidebar__version">{tied`Vývojové prostředí`}</span>
    }
    return (
      <a
        class="vdm-sidebar__version"
        href={link.href}
        mix={versionStyle}
        rel="noopener"
        target="_blank"
      >
        {tied`Verze ${link.value}`}
        <NewTabMark />
      </a>
    )
  }
}
