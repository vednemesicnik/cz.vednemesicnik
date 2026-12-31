import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { askCancel, cancelInvoice } from './cancel-invoice.ts'
import { createInvoice, showNewInvoice } from './create-invoice.tsx'
import { askDiscard, discardDraft } from './discard-draft.ts'
import { downloadDocument } from './download-document.tsx'
import { duplicateInvoice } from './duplicate-invoice.ts'
import { showInvoiceForm, updateInvoice } from './edit-invoice.tsx'
import { askEditPayment, editPayment, removePayment } from './edit-payment.ts'
import { saveNote, showNote } from './internal-note.tsx'
import { issueCorrection, showCorrectionForm } from './issue-correction.tsx'
import { issueInvoice } from './issue-invoice.tsx'
import { markSelectedPaid } from './mark-selected-paid.ts'
import { askMarkPaid, recordPayment, removePayments } from './record-payment.ts'
import { askRefund, recordRefund } from './record-refund.ts'
import { refileDocument } from './refile-document.ts'
import { resendInvoice, showResendForm } from './resend-invoice.tsx'
import { askReturnForCorrection, returnForCorrection } from './return-for-correction.ts'
import { sendInvoice, showSendForm } from './send-invoice.tsx'
import { showInvoice } from './show-invoice.tsx'
import { showInvoices } from './show-invoices.tsx'
import { showPreview } from './show-preview.tsx'
import { showQrCode } from './show-qr-code.ts'
import { askWriteOff, reverseWriteOff, writeOffInvoice } from './write-off-invoice.ts'

/** _Faktury vydané_: the list, one invoice with every act on it, and its document. */
export default createController(routes.invoices, {
  actions: {
    askCancel,
    askDiscard,
    askEditPayment,
    askMarkPaid,
    askRefund,
    askReturnForCorrection,
    askWriteOff,
    bulk: markSelectedPaid,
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
