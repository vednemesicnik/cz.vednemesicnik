import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { askCancel, cancelInvoice } from './cancel-invoice.tsx'
import { createInvoice, showNewInvoice } from './create-invoice.tsx'
import { askDiscard, discardDraft } from './discard-draft.tsx'
import { downloadDocument } from './download-document.tsx'
import { duplicateInvoice } from './duplicate-invoice.ts'
import { showInvoiceForm, updateInvoice } from './edit-invoice.tsx'
import { askEditPayment, editPayment, removePayment } from './edit-payment.tsx'
import { saveNote, showNote } from './internal-note.tsx'
import { issueCorrection, showCorrectionForm } from './issue-correction.tsx'
import { askIssue, issueInvoice } from './issue-invoice.tsx'
import { askMarkSelectedPaid, markSelectedPaid } from './mark-selected-paid.tsx'
import { askMarkPaid, recordPayment, removePayments } from './record-payment.tsx'
import { askRefund, recordRefund } from './record-refund.tsx'
import { refileDocument } from './refile-document.ts'
import { resendInvoice, showResendForm } from './resend-invoice.tsx'
import { askReturnForCorrection, returnForCorrection } from './return-for-correction.tsx'
import { sendInvoice, showSendForm } from './send-invoice.tsx'
import { showInvoice } from './show-invoice.tsx'
import { showInvoices } from './show-invoices.tsx'
import { showPreview } from './show-preview.tsx'
import { showQrCode } from './show-qr-code.ts'
import { askWriteOff, reverseWriteOff, writeOffInvoice } from './write-off-invoice.tsx'

/** _Faktury vydané_: the list, one invoice with every act on it, and its document. */
export default createController(routes.invoices, {
  actions: {
    askCancel,
    askDiscard,
    askEditPayment,
    askIssue,
    askMarkPaid,
    askMarkSelectedPaid,
    askRefund,
    askReturnForCorrection,
    askWriteOff,
    cancel: cancelInvoice,
    compose: showSendForm,
    create: createInvoice,
    createCreditNote: issueCorrection,
    creditNote: showCorrectionForm,
    detail: showInvoice,
    discard: discardDraft,
    document: downloadDocument,
    duplicate: duplicateInvoice,
    edit: showInvoiceForm,
    editPayment,
    index: showInvoices,
    issue: issueInvoice,
    markPaid: recordPayment,
    markSelectedPaid,
    markUnpaid: removePayments,
    new: showNewInvoice,
    note: showNote,
    preview: showPreview,
    qrCode: showQrCode,
    refileDocument,
    refund: recordRefund,
    removePayment,
    resend: showResendForm,
    resendSubmit: resendInvoice,
    restore: reverseWriteOff,
    returnForCorrection,
    saveNote,
    send: sendInvoice,
    update: updateInvoice,
    writeOff: writeOffInvoice,
  },
})
