import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { FailedDownloadKey } from '../../middleware/failed-download.server.ts'

/**
 * The file that could not be downloaded (`7k`), over the page the person was sent back to. A callout
 * and not a toast, because it holds the way to try again; the next load of the page takes it away.
 */
export function FailedDownload(_handle: Handle) {
  return () => {
    let download = getContext().get(FailedDownloadKey)
    if (download === null) return null

    return (
      <Callout tone="error">
        <p style={{ margin: 0 }}>{tied`Soubor ${download.fileName} se nepodařilo stáhnout.`}</p>
        <CalloutActions>
          <ButtonLink data-rmx-document href={download.href} size="sm" variant="outline">
            {tied`Zkusit znovu`}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
