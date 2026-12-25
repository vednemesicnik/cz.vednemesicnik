import { createController } from 'remix/router'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { ScanFiles } from '../../../data/scan-files.server.ts'
import type { ScanType } from '../../../domain/declaration-scan.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import type { RequestAccess } from '../requests/request-access.tsx'
import { createAskCloseAction, createCloseAction } from './close-application.ts'
import type { MembershipPages } from './pages.tsx'
import { ScanFailedPage } from './scan-failed-page.tsx'

export type MembershipsControllerDependencies = {
  access: RequestAccess
  memberships: Pick<MembershipStore, 'close' | 'findScan'>
  pages: MembershipPages
  reportError: ReportError
  scanFiles: Pick<ScanFiles, 'read' | 'remove'>
}

const EXTENSIONS: Record<ScanType, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

/*
 * A stranger's file on the app's own origin: shown as the type its first bytes had and as nothing
 * else, with nothing it could load or run, kept by nobody and changed by nobody on the way.
 */
const HEADERS = {
  'Cache-Control': 'private, no-store, no-transform',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex',
}

/**
 * What is done with one application beside its page: closing it (`23i`), and its signed declaration
 * at an address of its own (`23b`), for the photo on the page and the tab _Otevřít prohlášení_ opens.
 * Who may read it is asked at every request (`app/auth/access.server.ts`), as for the application
 * itself.
 */
export default function createMembershipsController({
  access,
  memberships,
  pages,
  reportError,
  scanFiles,
}: MembershipsControllerDependencies) {
  return createController(routes.admin.memberships, {
    actions: {
      askClose: createAskCloseAction(access, pages),
      close: createCloseAction({ access, memberships, reportError, scanFiles }),
      scan: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await access.allowedRequest(context, context.params.id)
          if (found instanceof Response) return found
          let scan =
            found.kind.id === MEMBERSHIP_KIND.id ? await memberships.findScan(found.id) : null
          if (scan === null) return access.notFound(context)
          let bytes: Uint8Array<ArrayBuffer> | null = null
          try {
            bytes = await scanFiles.read(scan.id)
            /* Closed since it was looked up: the file went with the application. */
            if (bytes === null && (await memberships.findScan(found.id)) === null) {
              return access.notFound(context)
            }
            if (bytes === null) throw new Error('A signed declaration has a row and no file')
          } catch (error) {
            console.error('A signed declaration was not read', error)
            reportError(error, 'data')
            return context.render(<ScanFailedPage retryHref={context.url.pathname} />, {
              headers: { 'Cache-Control': 'no-store' },
              status: 500,
            })
          }
          return new Response(bytes, {
            headers: {
              ...HEADERS,
              'Content-Disposition': `inline; filename="prohlaseni.${EXTENSIONS[scan.type]}"`,
              'Content-Length': String(bytes.byteLength),
              'Content-Type': scan.type,
            },
          })
        },
      },
    },
  })
}
