import type { ConnectedAccount } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import { createGoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { spreadsheetUrl } from '@vednemesicnik/server-kit/google/spreadsheet-url.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import { type AdmissionStore, createAdmissionStore } from '../data/admissions.server.ts'
import type { MembershipStore } from '../data/memberships.server.ts'
import type { RequestStore } from '../data/requests.server.ts'
import type { ScanFiles } from '../data/scan-files.server.ts'
import type { RegisterIds } from '../environment.server.ts'
import { createRegisterFiles } from '../google/register-files.server.ts'
import { createRegisterSheet } from '../google/register-sheet.server.ts'
import { createAdmissionMail, type SendAdmissionMail } from './admission-mail.server.ts'
import {
  createEndAdmission,
  createRemoveScan,
  type EndAdmission,
  type RemoveScan,
} from './end-admission.server.ts'
import { type AdmissionRecorder, createAdmissionRecorder } from './record-admission.server.ts'

/** Everything the pages and actions of an application need to admit the applicant. */
export type MembershipAdmissions = {
  end: EndAdmission
  /** Whether Google can be asked to write: the account is connected and the sheet is known. */
  isReady(): Promise<boolean>
  /** `null` while the deployment has no members' sheet to write to. */
  recorder: AdmissionRecorder | null
  removeScan: RemoveScan
  sendMail: SendAdmissionMail
  /** Where the members' sheet opens, or `null` for none. */
  sheetHref: string | null
  store: AdmissionStore
}

/** @param dependencies.registerIds The members' sheet and folder, or `null` for none. */
export function createMembershipAdmissions(dependencies: {
  connectedAccount: ConnectedAccount
  database: Database
  /** `AUTHORIZED_DOMAIN`, without the `@`. */
  domain: string
  mailer: Mailer
  memberships: MembershipStore
  registerIds: RegisterIds | null
  reportError: ReportError
  requests: RequestStore
  scanFiles: ScanFiles
}): MembershipAdmissions {
  let { connectedAccount, memberships, registerIds, reportError, requests, scanFiles } =
    dependencies
  let store = createAdmissionStore(dependencies.database)
  let removeScan = createRemoveScan({ reportError, scanFiles })
  let end = createEndAdmission({ admissions: store, memberships, removeScan })
  let sendMail = createAdmissionMail({
    domain: dependencies.domain,
    end,
    mailer: dependencies.mailer,
    memberships,
    requests,
  })

  let recorder: AdmissionRecorder | null = null
  if (registerIds !== null) {
    let call = createGoogleAsk({ area: 'register', account: connectedAccount.token, reportError })
    recorder = createAdmissionRecorder({
      admissions: store,
      memberships,
      register: {
        files: createRegisterFiles({ call, folderId: registerIds.folderId }),
        sheet: createRegisterSheet({ call, spreadsheetId: registerIds.spreadsheetId }),
      },
      scanFiles,
      sendMail,
    })
  }

  return {
    end,
    async isReady() {
      if (recorder === null) return false
      return (await connectedAccount.account.store.state()).status === 'connected'
    },
    recorder,
    removeScan,
    sendMail,
    sheetHref: registerIds === null ? null : spreadsheetUrl(registerIds.spreadsheetId),
    store,
  }
}
