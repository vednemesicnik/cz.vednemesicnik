import { get, post, route } from 'remix/routes'

/**
 * The typed URL contract for the whole app.
 *
 * URLs are English even though every visible string is Czech — same split as
 * cz.vednemesicnik, where the sign-in flow lives at /administration/sign-in.
 * Route keys mirror the URL, so `routes.invoices.markPaid` is
 * /invoices/:id/mark-paid.
 *
 * Leaves use absolute paths rather than `route('invoices', …)` prefixes: the
 * invoice URLs interleave collection actions (/invoices/new) with member actions
 * (/invoices/:id/edit), and spelling each one out is easier to read than
 * reconstructing it from a prefix.
 *
 * ## Why the member routes are keyed by `:id` and not by the number
 *
 * Because an invoice does not have a number for most of the time somebody is
 * working on it. Issuing is what spends a number, so a draft — which can be edited,
 * previewed, duplicated and deleted — has none, and a URL built on the number could
 * not address one. The id is assigned at creation and never changes, including
 * across issue, so a link to an invoice keeps working from the first keystroke.
 *
 * One consequence worth stating: a state change is its own POST route rather than a
 * general "update the invoice" endpoint. `/issue` spends a number, `/send` records
 * a channel and an address, `/cancel` writes a date — different fields, different
 * rules about which state they may be reached from, and one history entry each.
 */
export const routes = route({
  assets: get('/assets/*path'),
  home: '/',

  auth: {
    signIn: get('/sign-in'),
    /* Leaving asks first, so the question has this address to itself — one act, one path,
       `GET` for the question and `POST` for the answer. `10a` (90 Adresy a routování) lists it
       beside the invoice acts. */
    askSignOut: get('/sign-out'),
    signOut: post('/sign-out'),
    google: {
      callback: get('/sign-in/google/callback'),
      start: get('/sign-in/google'),
    },
  },

  invoices: {
    /*
     * Collection. Static segments win over /invoices/issued/:id on specificity.
     *
     * "issued" is the section, not a status — it is the navigation's "Faktury
     * vydané", and it leaves the door open for invoices that arrive rather than go
     * out. The status filter is a query on this same URL.
     */
    index: get('/invoices/issued'),
    new: get('/invoices/issued/new'),
    create: post('/invoices/issued/new'),
    bulk: post('/invoices/issued/bulk'),
    matchPayments: post('/invoices/issued/match-payments'),

    // Member.
    detail: get('/invoices/issued/:id'),
    update: post('/invoices/issued/:id'),
    edit: get('/invoices/issued/:id/edit'),
    /**
     * Issuing a corrective document — a screen, and beside `/new` and `/edit` because that is
     * what it is a sibling of.
     *
     * `10a`, 2 Sep 2026: *„změní-li se stav dokladu, který už existuje — karta, i s poli;
     * vznikne-li nový doklad s vlastním číslem, vlastní adresou a vlastním PDF — obrazovka."*
     * The act was the sixth confirmation until that test was written down, and it is above the
     * line: its fields do not say why somebody decided, they compose a new document. So the
     * `GET` draws a form rather than a question, and the `POST` issues.
     */
    creditNote: get('/invoices/issued/:id/credit-note'),
    createCreditNote: post('/invoices/issued/:id/credit-note'),
    preview: get('/invoices/issued/:id/preview'),
    /** The filed document itself, handed over as a download — not the screen. */
    document: get('/invoices/issued/:id/document'),
    qrCode: get('/invoices/issued/:id/qr.svg'),

    /** Makes the filed document again, as a new version, when the stored one stopped matching. */
    refileDocument: post('/invoices/issued/:id/refile'),

    /*
     * State changes, one route each — see the note above.
     *
     * Six of them ask before they act, and the question stands at the act's own address:
     * `10a` (90 Adresy a routování), *„adresu si zaslouží otázka, ne plocha, na které je
     * nakreslená."* The `GET` draws that question and the `POST` takes its answer, the way
     * `note` and `saveNote` share the note's address — one act, one path, whichever direction
     * the request goes. What has no question has no `GET`: `restore`, `duplicate`, `issue` and
     * `markUnpaid` post straight through from a menu that promises no ellipsis.
     *
     * The sixth is `refund`, which took the place `correct` left on 12 Sep 2026: that one
     * issued a document rather than changing one, so it is not on this list at all — it is
     * `creditNote` above, a screen. `3g · Seznam faktur` carries the same six.
     */
    askCancel: get('/invoices/issued/:id/cancel'),
    cancel: post('/invoices/issued/:id/cancel'),
    restore: post('/invoices/issued/:id/restore'),
    askReturnForCorrection: get('/invoices/issued/:id/return'),
    returnForCorrection: post('/invoices/issued/:id/return'),
    askWriteOff: get('/invoices/issued/:id/write-off'),
    writeOff: post('/invoices/issued/:id/write-off'),
    askDiscard: get('/invoices/issued/:id/discard'),
    discard: post('/invoices/issued/:id/discard'),
    duplicate: post('/invoices/issued/:id/duplicate'),
    issue: post('/invoices/issued/:id/issue'),
    askMarkPaid: get('/invoices/issued/:id/mark-paid'),
    markPaid: post('/invoices/issued/:id/mark-paid'),
    /*
     * `refund` and never `return`, which belongs to *Vrátit k opravě* two lines up. They are
     * opposite directions of one Czech word — the document goes back to us, the money goes back
     * to the customer — and two acts under one name is the fault `Řádek tabulky → Menu řádku`
     * bans, seen from the other side. `10a` names the path after the act, so the act's name
     * decides the path (`7m · Opravný doklad`).
     */
    askRefund: get('/invoices/issued/:id/refund'),
    refund: post('/invoices/issued/:id/refund'),
    markUnpaid: post('/invoices/issued/:id/mark-unpaid'),
    /*
     * One payment's acts, and not two more of the six above: their subject is the payment, so it
     * has a segment of its own and the act follows it — `10a`, *Platba je předmět*. None of them
     * can be reached from a list row, where no payment is shown (`3g · Seznam faktur`). `remove`
     * has no `GET`, because it is the word at the foot of `edit`'s card and asks nothing itself.
     */
    askEditPayment: get('/invoices/issued/:id/payments/:paymentId/edit'),
    editPayment: post('/invoices/issued/:id/payments/:paymentId/edit'),
    removePayment: post('/invoices/issued/:id/payments/:paymentId/remove'),
    /**
     * The internal note, which is a region before it is an act: GET draws it on its own, POST
     * writes it. One address for both, the way `detail` and `update` share the doklad's.
     *
     * The note shows in two places and is written in one panel, so the drawing has to have an
     * address of its own — that is what lets the doklad hang a `<Frame>` on it and reload the
     * sentence rather than repaint it by hand.
     */
    note: get('/invoices/issued/:id/note'),
    saveNote: post('/invoices/issued/:id/note'),
    remind: post('/invoices/issued/:id/remind'),
    /** GET composes the message, POST records that it went. */
    compose: get('/invoices/issued/:id/send'),
    send: post('/invoices/issued/:id/send'),
    /**
     * Repairing a bounced address and sending again.
     *
     * Its own pair rather than a mode of `/send`, because it is a different screen: no
     * subject, no message, one address and one decision about the customer's card. `8b`
     * draws it as such and the actions that lead here — *Opravit* on the row, *Opravit
     * adresu* in the band — say "opravit", not "napsat".
     */
    resend: get('/invoices/issued/:id/resend'),
    resendSubmit: post('/invoices/issued/:id/resend'),
  },

  customers: {
    index: get('/customers'),
    new: get('/customers/new'),
    create: post('/customers/new'),

    detail: get('/customers/:id'),
    update: post('/customers/:id'),
    /*
     * The record as it reads, and the record as it is typed — `1l` and `1m`, two addresses
     * because they are two different acts. *"Údaje se čtou častěji než mění"*, so the tab
     * lands on the reading and editing is a thing you go and do.
     */
    details: get('/customers/:id/udaje'),
    edit: get('/customers/:id/edit'),
    archive: post('/customers/:id/archive'),
    /*
     * Only ever reaches a customer nobody billed — `isDeletable`. The `GET` is the question,
     * standing at the act's own address like the invoice acts above; three of its four answers
     * refuse and point at archiving instead.
     */
    askDelete: get('/customers/:id/smazat'),
    delete: post('/customers/:id/smazat'),

    /*
     * The recurrence tab. A path rather than the design's `?tab=recurring`, because this
     * file is a typed URL contract and a query string is not part of one — the tab strip
     * is the affordance, the path is the address.
     */
    recurrence: get('/customers/:id/opakovani'),

    /*
     * "nove" before ":planId", and it wins on specificity the same way /invoices/issued/new
     * does — a rule being written has no id to be addressed by, because ids are minted at
     * save and the design's `1h` is explicit that nothing exists until then.
     *
     * Four addresses rather than one, because starting a rule is a question before it is a
     * form: `nove` asks it (`1f`), `nove/vyber` is the picker over the top of it (`1g`),
     * and the two answers land on `nove/z-faktury/:invoiceId` (`1h`) or `nove/rucne` for
     * the rule whose first invoice does not exist yet.
     */
    recurrenceNew: get('/customers/:id/opakovani/nove'),
    recurrencePick: get('/customers/:id/opakovani/nove/vyber'),
    recurrenceBlank: get('/customers/:id/opakovani/nove/rucne'),
    recurrenceFromInvoice: get('/customers/:id/opakovani/nove/z-faktury/:invoiceId'),
    recurrenceCreate: post('/customers/:id/opakovani/nove'),

    /*
     * One address for a rule, and the design draws it as the editor — `1i` carries the same
     * URL as the panel it sits in. There is no separate read-only view of a running rule,
     * because every number it would show has a control above it that decides that number.
     * A rule that is over is the exception, and `1k` is the screen for it: *"neaktivní
     * pravidlo je historie, ne formulář"*.
     */
    recurrenceRule: get('/customers/:id/opakovani/:planId'),
    recurrenceUpdate: post('/customers/:id/opakovani/:planId'),
    recurrencePause: post('/customers/:id/opakovani/:planId/pozastavit'),
    recurrenceResume: post('/customers/:id/opakovani/:planId/zapnout'),
    recurrenceEnd: post('/customers/:id/opakovani/:planId/ukoncit'),
    recurrenceDelete: post('/customers/:id/opakovani/:planId/smazat'),
  },

  /*
   * Looking a party up in the business register (`9c/5`), as JSON for the invoice form's island.
   *
   * No screen stands here, so `10a` has nothing to say about it, and the IČO travels in the
   * query for the reason a search's terms do: it is what is being asked, not a thing with an
   * address. Without JavaScript the same lookup is a round trip through the form itself.
   */
  registry: {
    lookup: get('/registry'),
  },

  /*
   * Six sections, one address each, and `10a` decides that rather than preference: it keeps
   * one path per screen and the screen's own state in the query, and a settings section is
   * not the state of one screen — it has its own heading, its own content and its own way of
   * saving. So there is no `?section=`.
   */
  settings: {
    /*
     * The rozcestník, and a screen rather than a redirect onto the first section: the panel
     * item needs an address that lights up, `Nastavení / …` needs a first crumb that opens,
     * and this is the only place all six are visible at once — which is what lets somebody
     * who came for something else notice that the backup has stopped.
     */
    index: get('/settings'),
    /*
     * The editor's own preferences — appearance, the signature, signing out. Nothing on it
     * is typed into a field waiting for a button, so it has no `Uložit` at all.
     */
    account: get('/settings/account'),
    /* What leaves the app. A readout and no field, so there is nothing here to save. */
    backup: get('/settings/backup'),
    /*
     * The code lists — today the units the MJ column offers, tomorrow whatever else
     * turns out to be a list somebody maintains rather than a field somebody types.
     * Plural and its own page from the start, so the second list is a block on it
     * rather than a second address.
     */
    codeLists: get('/settings/code-lists'),
    saveCodeLists: post('/settings/code-lists'),
    /* The default texts an invoice and a reminder go out with. */
    email: get('/settings/email'),
    saveEmail: post('/settings/email'),
    /* What the document says about being paid: the account, the IBAN, the due days, the footer. */
    invoicing: get('/settings/invoicing'),
    saveInvoicing: post('/settings/invoicing'),
    /* Who the association is — copied onto an invoice at the moment it is created. */
    organization: get('/settings/organization'),
    saveOrganization: post('/settings/organization'),
    /*
     * The named values that apply on the click instead of waiting for a button, behind one
     * whitelisted key. One address for all of them even though they store themselves in
     * different places — the theme in a cookie, QR platba in the settings row — because what
     * they share is the shape: no validation to fail, nothing to lose by being written
     * immediately, and a position that is its own confirmation.
     *
     * Two answers, because there are two callers. A submitted form needs somewhere to land
     * and gets the redirect the key names. The island has already painted the choice and asks
     * for `204` instead — which is what lets it tell a stored value from `requireEditor()`
     * bouncing an expired session, since a fetch cannot see past a redirect it follows.
     */
    preference: post('/settings/preference'),
    /*
     * Ending a sign-in, one row or all the other rows.
     *
     * `revokeSession` is not in `10a`: that map names screens and questions, and a row's
     * *Ukončit* is neither — it acts on the press, the way `preference` and `signature` above
     * do. Ending every other sign-in asks first, so it has a `GET` for its question, at the
     * address the answer posts to.
     *
     * **Which session is being ended travels in the body, not in the path.** A session id is
     * the payload of a signed cookie, and a path is written into the browser's history and
     * into every line `logger()` prints — so addressing the row that way would copy one live
     * session's identifier into two places that outlive the request and get shared.
     */
    askRevokeOtherSessions: get('/settings/account/sessions/revoke-others'),
    revokeOtherSessions: post('/settings/account/sessions/revoke-others'),
    revokeSession: post('/settings/account/sessions/revoke'),
    /* Under the account, like the sign-ins above it: what it writes belongs to the person,
       not to the association. */
    signature: post('/settings/account/signature'),
    /*
     * The signature's bytes, addressed by the sha256 they are stored under. A key can
     * never point at different bytes than it did before, which is what makes the year
     * of caching on the response honest rather than optimistic.
     *
     * Outside `/settings/account` and general on purpose: the preview of a document has to
     * show the signature frozen onto it by whoever issued it, which is rarely the person
     * looking.
     */
    signatureImage: get('/settings/signature/:key'),
  },
})
