# 0247. Fakturace writes the accountant's sheet as its own account, and starts without it

- Date: 2026-12-30
- Issues: #1994

## Context

The accountant's sheet was written by a script, `SCRIPT__Sheets__Accounting_Export`, which cleared a tab
and then filled it, so a failure in between left the accountant an empty one. It was kept because the
accountant works in the sheet, which needs no script: Žádosti and Publikace write theirs as the app's
own Google account. The app also refused to start without any one of its services, so a missing address of the
export would have stopped the invoicing.

## Outcome

- **Fakturace has an app account, `fakturace.app@`**, connected in Settings through the server kit, as in
  Žádosti and Schůzky. Putting it together (`createConnectedAccount()`), the banner's sentence, the
  sorting of Google's answers and the cells of a spreadsheet moved into the kit.
- **The sheet is written in one `batchUpdate`**, every year that has a document and whose fingerprint
  differs, so it is written whole or not at all. The fingerprint is in the tab's metadata.
- **It asks for spreadsheets alone** (`auth/spreadsheets`), where Žádosti needs all of Drive to file a
  document into a folder somebody else made.
- **What only one job needs does not stop the app.** Without the sheet's ID, the connected account or the
  script of returned e-mails that job fails by the name of what is missing. `TOKEN_KEY` and the
  account's address are needed for the start, as in the other apps.
- **Connecting the account is a change of Settings and is recorded**, here and in Žádosti. A
  disconnection is not: Google ends it, and the record holds what a person did.

## What follows

- Filing the PDFs as the account (#1998) needs a wider scope, so the account is connected once more then.
- Schůzky and Publikace record the connection when they take the record over (#2047, #2048), with
  `changeField` of the kit's store. Publikace keeps its older table `drive_account` and its own controller.
- The script is retired by hand once the app has written the sheet
  ([\_deploy-to-fly.md](../_deploy-to-fly.md#the-apps-account-the-mailbox-and-the-shared-drive)).

## Turned down

- **The scope `auth/drive` from the start**, to save connecting the account again. The app would hold a
  token to every document of the account for months before anything uses it.
- **Refusing the start without the sheet's ID**, as Žádosti does without its register. There an admission
  has nowhere to go; here only the accountant's copy is late.
- **A row for a disconnection without a person.** The table would need a person who may be missing, for
  something the card and the banner already say.
