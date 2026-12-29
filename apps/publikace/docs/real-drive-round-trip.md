# The round trip against the real Drive

The suite and `pnpm app:fake` run every Drive, Docs and Mailer call against
`app/drive/fake-drive.server.ts` and a recording mailer. Those can only promise what the code
already expects. This run sends the same calls to the real services, from a local app, on a
test shared drive, through the Mailer of `publikace@`, to testers' addresses only. It is done once locally and once more on production before
the newsroom moves off the scripts. Until both pass, the scripts and the sheets stay the real
path.

A check that fails ends in one of two places. It is a fix with a test in the module's
`*.server.test.ts` that feeds the real answer through the injected `fetch`, or, when Drive cannot
do what the code assumes, a new issue. Each result goes into a comment on the issue that asked
for the run.

## Before the run

Nothing here is real data in the repository: the IDs, the URLs and the testers' addresses live in
`.env` and in the testers' own mailboxes, never in a file that is tracked.

**The Cloud project of the OAuth client** (the one `GOOGLE_CLIENT_ID` names):

- [ ] the authorised redirect URIs include both `http://localhost:44100/sign-in/google/callback`
      and `http://localhost:44100/settings/account/callback`;
- [ ] the consent screen offers the `https://www.googleapis.com/auth/drive` scope;
- [ ] the **Google Drive API**, the **Google Docs API** and the **Google Sheets API** are
      enabled. The Docs API writes the article's name into the copied Doc
      (`documents.batchUpdate`, `replaceAllText`); the Sheets API writes the Registr and each
      Evidence (cz.vednemesicnik.publikace#111).

**A test Registr**, never the real one. Each write puts the app's whole list _Vydání z aplikace_
from one database, so a local run against the real Registr would replace production's rows with
its own:

- [ ] a spreadsheet named `Registr` in the root of the test shared drive, with a list
      `Vydání` holding a header row and one made-up issue, as the scripts' list looks;
- [ ] `publikace.app@` edits it as a Content manager of the test drive, with nothing shared by
      hand;
- [ ] its ID is `REGISTRY_SPREADSHEET_ID`.

**A test shared drive**, never _Publikace_ or a folder the scripts use:

- [ ] `publikace.app@` is a member with the role **Content manager**, not Manager, because that
      is its role on _Publikace_ and the cleanup's bin is what is being tried;
- [ ] a folder in it holds the issues, and its ID is `ISSUES_FOLDER_ID`;
- [x] the drive allows sharing with people outside the organisation, and the issues folder is
      shared as _Každý, kdo má odkaz · Přispěvatel_. Every issue, article folder and Doc inherits it, as on
      _Redakce_: an author outside the domain edits the Doc through its link.

**The article template**, which is not on the shared drive. On a shared drive every member who can
write may change or bin it. `TEMPLATE__Publication__Article` lives in `publikace.app@`'s own _Můj
disk → Templates_, where only that account edits it and the app copies it as its owner. It is a
Doc without code:

- [ ] a copy of the template, made as `publikace.app@` with _Vytvořit kopii_ in Drive. Its body
      still contains `{{NAZEV_CLANKU}}`, _Rozšíření › Apps Script_ opens an empty project of its
      own rather than a bound one, and its ID is `ARTICLE_TEMPLATE_DOCUMENT_ID`.
- [ ] shared as _Kdokoli ve vednemesicnik.cz · Čtenář_, so that _Šablona článku_ in Nastavení ›
      Soubory na Disku opens for an editor-in-chief; `publikace.app@` stays its only editor.

**The Mailer of `publikace@`** (`SCRIPT__Mail__Send`), its existing deployment and not a new
one. `OWN_SECRET` belongs to the project, so a second deployment would share it and keep
nothing apart. What keeps the run away from real people is the recipients alone, and the Mailer
sends to nobody the request does not name:

- [ ] `GET` on its `/exec` URL answers with the JSON contract. An HTML page means the deployment
      is not _Anyone_ or the project was never authorised;
- [ ] that URL as `GAS_MAIL_SEND_URL`, and `OWN_SECRET` from the project's Script Properties as
      `GAS_MAIL_SEND_SECRET`, copied by the tester;
- [ ] every address the run types into a form is one a tester reads.

**`.env`**, edited by the tester:

- [ ] `ISSUES_FOLDER_ID` and `ARTICLE_TEMPLATE_DOCUMENT_ID` as above, `GAS_MAIL_SEND_URL` and
      `GAS_MAIL_SEND_SECRET`, and `DRIVE_TOKEN_KEY` set;
- [ ] `DRIVE_ACCOUNT_EMAIL` empty (it defaults to `publikace.app@` on `AUTHORIZED_DOMAIN`);
- [ ] `REGISTRY_SPREADSHEET_ID` the test Registr's, never the real one's.

The run's database is not a line in `.env`. It is set on the command line, because Node's
`--env-file` never overrides a variable that is already set, so the run stays apart from the dev
database without `.env` changing:

```sh
env DATABASE_PATH=./db/round-trip.sqlite pnpm app:dev
```

The server reads `.env` only when it starts, so every change to it means a restart. Sign in at
`http://localhost:44100`, and in _Nastavení_ connect the account with _Připojit účet_ as
`publikace.app@`. Settings shows it connected, and the account banner is gone.

## The run

In order: each check uses what the one before it made.

1. **An issue makes its folders.** _Nové vydání_ with a test name. The issues folder now holds a
   folder of that name, and inside it `Články` and `_Podklady_pro_tisk`. Nothing else appears
   anywhere on the drive.

   _Dokončit vydání_ adds only what is missing. Stop the app and, with `sqlite3`, run
   `UPDATE issues SET print_folder_id = NULL, completed_at = NULL WHERE name = '…'`, then start
   it again. The issue is _Nedokončené_. Do it twice:
   - with `_Podklady_pro_tisk` left in place, _Dokončit vydání_ adopts it, and no second folder
     appears. This is the look-up by name on a shared drive;
   - with `_Podklady_pro_tisk` moved to the bin in Drive first, _Dokončit vydání_ makes a new one
     beside `Články`, and the one in the bin stays there.

2. **An article makes its folder, its two folders, its Doc and `_meta.json`.** Open the
   newsroom's link from the issue's page and send the form with one or two authors on testers'
   addresses. In `Články` there is a folder named after the article holding:
   - the folders `Obrazová díla` and `Licence`, both empty;
   - the Doc, a copy of the template with the article's name where `{{NAZEV_CLANKU}}` was;
   - `_meta.json` with `docId`, `articleName`, `issue`, `articleFolderId`, `issueFolderId`,
     `sheetId` (`null`) and `authors`.

   Open the Doc. Its menu bar has no menu of the app's and nothing asks for authorization: the
   Doc carries only the text.

3. **A failed step leaves its files in the bin.** Start the app with a template ID that does not
   exist, `env DATABASE_PATH=./db/round-trip.sqlite ARTICLE_TEMPLATE_DOCUMENT_ID=1doesNotExist pnpm app:dev`,
   and send another article. The page refuses it (`20c`), the log says the Doc was not copied
   with HTTP 404, and the article has no row. The folder that attempt made is not in `Články`
   but in the shared drive's own bin: the drive's menu, _Zobrazit koš_, and not the bin in the
   sidebar, which holds only _Můj disk_. That bin loads its list as it scrolls, so a file missing
   from it is best looked up by its ID from the database, `drive.google.com/file/d/<id>/view`,
   whose page says _Soubor je v koši_. That it got there is the check that a Content manager can
   move a file to the bin. No e-mail went out. Start the app again without the override.

4. **The welcome e-mail arrives once per author.** Every author of the article in check 2 has
   one e-mail, _Článek „…“ je ve vydání …_, from `publikace@`. Then send the same form again, the
   way a retry after a lost answer does. The form is sent by `fetch` and leaves no history
   entry, so the browser's back button does not bring it back. Replay the request instead, with
   its one-time key from `SELECT form_key FROM articles`, and the same fields:

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:44100/l/<key>/article \
     --data-urlencode "formKey=<form_key>" --data-urlencode "intent=create" \
     --data-urlencode "name=<article>" \
     --data-urlencode "author-name=<name>" --data-urlencode "author-email=<address>"
   ```

   The answer is `20d` again, there is still one article, and no second e-mail arrives.

5. **Nothing the old scripts use was touched.** The Registr, every issue's Evidence sheet and the
   folders the scripts use show no change since the run began: check the _Poslední úprava_
   column in Drive and the sheets' version history.

6. **An upload goes to `Obrazová díla`.** From the article page's link to the artworks, upload
   a JPEG, a PNG, a HEIC and a TIFF. Each is in the article's `Obrazová díla`, named by its hash with its
   extension, at its full size. Every upload is resumable. Include one close to the page's limit
   of 15 MB, the size that resumable uploads are for.

7. **The licence carries its preview.** Fill in author and source for each and send with _Odeslat
   díla_. The article's `Licence` now has a PDF per artwork, `<hash>.pdf`. Open each:
   - the preview image is in it, from the artwork's thumbnail;
   - for a format Drive makes no thumbnail of, the PDF says _[Náhled není k dispozici]_, and the
     batch was still sent.

   Note which formats got a preview: HEIC and TIFF are the open question. Temporary Docs named
   `_tmp_licence_…` are all in the bin, and nothing new is in the article folder itself.

8. **The consent request arrives once, with every PDF.** The provider's address has one e-mail
   whose subject begins _Žádost o potvrzení souhlasu s užitím obrazových děl_ and ends with a
   `[tag]`. It names the provider and their address above the terms, and
   carries one PDF per artwork. Repeat with as many artworks as the page takes, up to
   20, to see the attachments under the Mailer's 25 MB. Then replay the send with the same form
   key, as in check 4: nobody gets a second e-mail.

9. **The reply check finds the reply.** Reply _Souhlasím_ to the request from the provider's
   mailbox. Send `SCRIPT__Mail__Reply_Check` one signed `check` item. Sign it the way
   `signEnvelope()` in `@vednemesicnik/server-kit/signed-envelope.server.ts` signs the Mailer's, under the reply check's
   own secret. Its fields: `sender` is the provider's address, `subjectPrefix` is the prefix
   above, `subjectTag` is the tag without its brackets, and `expectedReply` is `souhlasím`. The
   script that signs it reads the secret from the environment, typed with `read -s`, so it
   lands on no screen and in no file. The answer is `reply_matches` with the thread, its
   `threadId`, the reply's `replyMessageId` and its `replyText`. Nothing in the app changes: the
   app learns of a reply only from its own job, as "The replies about artworks" below tries.

10. **A failed batch and the 24-hour sweep.**
    - Send a batch of five artworks or more and stop the app while it is still sending: a
      licence takes about ten seconds, so twenty seconds in, some exist and nothing is
      committed. Start it again. The licences and temporary Docs that batch made are in the bin,
      the artworks are back on their page, and nobody got an e-mail.
    - Upload two artworks and send neither. In Drive, move one of them out of `Obrazová díla`.
      Open it by its `drive_file_id`, because the same image uploaded twice gets the same name.
      Stop the app, run
      `UPDATE artworks SET uploaded_at = '2000-01-01T00:00:00.000Z' WHERE batch_id IS NULL AND removed_at IS NULL`,
      and start it: the sweep runs at startup. The one still in `Obrazová díla` is in the
      bin. The one that was moved is where it was moved to. Both have `removed_at` and leave the
      page.

11. **A folder somebody binned stays binned until a person brings it back.** Put the article's
    `Licence` in the bin from Drive.
    - Open the article's link to the artworks: the page says _Zkuste to později. Z tohoto odkazu
      teď nejde díla nahrát ani odeslat._, and a chosen file is refused on its card.
    - Open the issue's page: under the article's row stands _Obnovte složku Licence z koše…_ with
      _Zkontrolovat znovu_, and the issue counts one in _Čeká na vás_ on the overview.
    - Follow the link on _Licence_ in that sentence. Note what Drive shows for a folder in the
      bin, and whether it offers to restore it there: the link stays only if it does.
    - Restore it, then _Zkontrolovat znovu_: _Složka je zpátky na sdíleném disku Publikace._, and
      the Callout is gone. Nothing was created on Drive in between.
    - Bin it again, open the link to mark it, restore it and open the issue's page: it stands at
      once with the Callout and _Kontroluje se…_, then the Callout goes without a toast (cz.vednemesicnik.publikace#149).

## Proofreaders in the app

A proofreader signs in with Google like an editor-in-chief and sees only `/proofreading` (cz.vednemesicnik.publikace#82).
Who is one is the address in Nastavení › Korektura, asked of the membership service as a group
in Přístup is. The suite fakes the service, so what Google and the service answer is checked
here:

- [ ] the group of proofreaders is in `allowedGroups` of `SCRIPT__Auth__Group_Membership`, as
      every group in Přístup is (row 27 of `03`). Without it Nastavení shows the Callout under the
      address and the proofreaders get `notlisted`;
- [ ] a member of the group who is not in Přístup signs in and lands on `/proofreading`, whose
      panel has the one section _Korektura_; `/issues/…` answers _Sem má přístup jen šéfredakce_;
- [ ] _Vzít si korekturu_ on an article handed over in check 1–2 shows _Korektura · od … · ‹the
      account's name›_ in the issue detail, and _Zrušit korekturu_ returns it to _Dopsáno_;
- [ ] the link _Otevřít v Publikaci_ in a digest (the section below), opened in the Gmail app on
      iOS and on Android while signed out, goes through Google's sign-in inside the Gmail window
      and lands on the article's card (row 59 of `03`). If the window refuses the sign-in, that
      is said in the issue: the proofreaders then open the link in a browser.

## The final version

_Označit finální verzi…_ on the page Korektura exports the article's Doc to PDF and stores it in
the article folder (cz.vednemesicnik.publikace#88). The suite exports a fake Doc on a fake Drive, so what the real Drive does
is checked here, on an article taken in the section above:

- [ ] the dialog names the article and its authors' signatures; _Označit finální verzi_ ends with
      _Finální verze je uložená._ and the card shows _K souhlasu_ with _Otevřít PDF_;
- [ ] the article folder holds one `<sha256>.pdf` whose pages are the Doc as it was, and
      _Otevřít PDF_ opens it for the proofreader, who is not a member of the shared drive;
- [ ] a word typed in the Doc a few seconds before _Označit finální verzi_ is in the PDF. Should it be missing, the
      app would keep the content with it as the approved one, and a word no author saw could go to print: a serious
      finding;
- [ ] _Vrátit_ puts the PDF in the shared drive's bin and the article back in _Korektura_ of the
      same take, with its date;
- [ ] with the Doc in the bin, the dialog says _Dejte vědět šéfredakci._ to the proofreader and
      _Obnovte dokument z koše…_ to an editor-in-chief, and nothing is stored;
- [ ] with an open suggestion in the Doc, the dialog says to have the editor or the author accept or reject it, and the article folder
      has no new PDF. Try each kind alone: a word added, a word deleted, a change of formatting, one inside a
      table, in a footnote, in a header and in a second tab. One that gets through shows in the PDF, and is a
      finding;
- [ ] after the suggestion is accepted, and another time rejected, the same dialog goes through at once.
      Nothing Google still reports as open is missing from the Doc's own list of suggested edits, or the
      article could never be marked;
- [ ] an open comment alone stops nothing;
- [ ] _Označit novou finální verzi…_ and _Označit novou verzi…_ refuse over an open suggestion the same way, and
      the version before stands;
- [ ] once the job of the section _The article approvals_ below ran, _Zrušit finální verzi_ on a page open since
      before answers _Finální verzi už nelze zrušit._ and the PDF stays where it was.

## The replies about artworks

The app asks `SCRIPT__Mail__Reply_Check` itself, every half an hour at :10 and :40, writes down what the providers
answered and files a consent's conversation as a PDF in `Licence`. The suite covers what a reply does and
what a run cut short leaves; what it cannot cover is what Gmail returns and how Drive makes the PDF on a
shared drive. _Spustit teď_ on `/settings/jobs/artwork-replies` runs it at once.

The local app needs `GAS_MAIL_REPLY_CHECK_URL` and `GAS_MAIL_REPLY_CHECK_SECRET` in its `.env`, typed there by
the person who runs this. It asks the real mailbox, so every request goes to a mailbox you can read.

1. Send a consent request from an artworks page and run the job before anybody answers: the run ends well
   and the batch stays _U poskytovatele_.
2. Answer the e-mail from the provider's mailbox with _ok, souhlas_, and run the job. `/review`
   shows the card with the reply, the panel counts one, and the issue's page shows _Ke kontrole_
   with _odpověď „ok, souhlas“_. Nothing new is in `Licence`.
3. _Je to souhlas_: the toast names the job's next time, :10 or :40. Run the job. `Licence` holds one PDF named
   `‹poskytovatel› - obrazová díla ‹sha256›.pdf`, with the whole conversation and the note
   _Odpověď poskytovatele byla ručně posouzena jako souhlas._ The issue's page shows _Schváleno_,
   and the temporary Doc `_tmp_‹id›` is in the bin.
4. On a second batch, archive the thread in `publikace@`'s mailbox first, then answer exactly
   _Souhlasím_, and run the job. The reply is found though the thread is not in the inbox. The
   batch goes straight to _Schváleno_, and its PDF carries no note.
5. **Compare that PDF with one `SCRIPT__Publication__Artwork_Replies` made.** The words are the same, those of
   every message with its _Od_, _Komu_, _Datum_, _Předmět_ and _Message-ID_ included. The look may differ, since
   Drive makes this one through a Doc. Answer once from a mail client that sends rich HTML, with a signature, a
   picture and a quote of the request: everything written is there to read, nothing overlaps or runs off the
   page, and a picture has given way to its description.
6. On a third batch, answer _Souhlasím_, run the job, and stop the app as soon as the run's row appears:

   ```sh
   db=db/round-trip.sqlite
   last=$(sqlite3 -readonly $db 'select coalesce(max(rowid), 0) from job_runs')
   until [ "$(sqlite3 -readonly $db "select count(*) from job_runs where rowid > $last")" -gt 0 ]; do
     sleep 0.1
   done
   kill -9 "$(lsof -tiTCP:44100 -sTCP:LISTEN)"
   ```

   A plain `kill` would let the run finish. Start the app again, wait ten minutes, until the job is no longer
   _Běží_, and run it. `Licence` holds one PDF for that batch, not two, no temporary Doc is
   left outside the bin, and the batch is _Schváleno_.

7. On a fourth batch, answer with text under a quoted line („Souhlasím“, the quote, then „Ale bez
   třetího obrázku.“). The card shows both of the sender's lines, with the quoted request closed under one
   line between them, and nothing is archived.
8. From Outlook and from Seznam, which mark no line of the quote, answer one request each with „Souhlasím“ above the
   quote and nothing else, and another with „Ale bez třetího obrázku.“ under the quote as well. The first is
   _Schváleno_; the second looks as in step 7. A clean _Souhlasím_ in `/review` means that the client writes
   something around the quote that `SCRIPT__Mail__Reply_Check` does not know. It is safe, and the shape of
   that reply goes into the script's tests.
9. With an open batch, take the secret's last character away, restart the app and run the job: it fails with
   _Reply check failed: unauthorized_, and no batch changes.

## The article approvals

The app sends the final versions of the issues made in it, reads their authors' replies and files the consents
itself, every half an hour at :20 and :50. The suite covers what each answer does and what a run cut short leaves;
what it cannot cover is the real Mailer with a PDF, what Gmail returns and how the PDF of a conversation looks.
_Spustit teď_ on `/settings/jobs/approval-send` runs it at once. The old `SCRIPT__Publication__Approval_Send` under
`publikace@` keeps sending the clauses of the issues made before the app, from their Evidence; the two never see
each other's clauses.

The local app needs the Mailer's and the reply check's variables in its `.env`, typed there by the person who runs
this. The e-mails are real, so every author has a mailbox you can read.

1. Mark the final version of an article with two authors and run the job. Each author gets _Žádost o potvrzení finální verze článku „‹název›“ –
   ‹vydání› [clause_…]_ from `publikace@`, with the PDF attached as `‹sha256›.pdf` and the clause
   word for word as `SCRIPT__Publication__Article_Approvals` sent it. The issue's page shows _K souhlasu · souhlas 0 ze 2
   autorů_, and _Zrušit finální verzi_ is gone.
2. Run the job again at once: no second e-mail.
3. Answer exactly _Souhlasím_ from the first author and _Souhlasím, jen prosím jiný podpis._ from
   the second, and run the job. `Licence` holds one PDF, `‹autor› - redakční doložka ‹sha256›.pdf`.
   `/review` shows the second reply as _Finální verze článku · ‹vydání›_ beside any artwork's, the
   panel counts it, and the issue's page shows _Ke kontrole · Jiná odpověď · ‹autor›_.
   An objection written under the quote is read as in step 8 of the artworks above, by the same script.
4. _Je to souhlas_, then run the job. `Licence` holds the second PDF with the note _Odpověď autora
   byla ručně posouzena jako souhlas._, and the issue's page shows _Schváleno_.
5. On another article with two authors, run the job and stop the app once the first author's e-mail has arrived
   and before the run ends:

   ```sh
   kill -9 "$(lsof -tiTCP:44100 -sTCP:LISTEN)"
   ```

   The run writes down what it sent only after the last e-mail, so the issue's page still shows both authors
   _Čeká na odeslání_; if it does not, the app was stopped too late, so repeat this on another article. Start the
   app again, wait until the job is no longer _Běží_ and run it: each author has one e-mail, not two, because the
   Mailer's key is made of the clause's `sendKey`.

6. `/settings/jobs` lists _Žádosti a odpovědi u článků_ with its last run.
7. On the article of step 4, now _Schváleno_, add a comment in its Doc and open the issue's page:
   it stays _Schváleno_. Suggest an edit there, wait a minute and open the page: still _Schváleno_. Type a word in the
   Doc, wait a minute for Drive to save the revision and open the page again: _Upraveno po schválení · poslední úprava
   ‹dnes›_, the button _Označit novou verzi…_ in the row, and the open row's Callout _Text dokumentu byl po uložení
   PDF upraven_. Mark the new version and run the job: each author gets the e-mail that opens with _Váš předchozí
   souhlas se vztahuje k dřívější verzi._

## The print folder

The app fills `_Podklady_pro_tisk` of every open issue itself, every hour at half past. The suite covers
what goes there and what is recorded; what it cannot cover is how Drive copies on the shared drive, how
the .docx export converts, and what the designer sees in _Podklady_. _Spustit teď_ on
`/settings/jobs/print-handoff` runs it at once, so nothing waits for the half hour.

1. With an approved article and an article whose artworks have consent, run the job. The print
   folder gets a folder per article, named after it: the text as a Google Doc with the approved
   version's content, the artworks as `obr-01`, `obr-02`… The sheet _Podklady_ lists one row per
   artwork, _Aktualizováno_ in Prague's time, and the issue detail (`12t`) says how many texts and
   artworks the folder holds and when the last full run was.
2. Before the run, the approved article's Doc has an open comment made **before** the final version was marked,
   and gets an open suggestion **after** its approval, since none can be open when a version is marked. The copy
   shows neither: no comment, and the text without the suggested edit and without its mark. **Compare its words
   with the PDF the authors approved**: they are the same.

   A suggestion alone makes a revision: on 24 December 2026 a few suggested words turned an approved article on
   the test Drive to _Upraveno po schválení_ and held its copy back (#1772). The app has compared the content
   since, and only the real Google shows whether it answers with the same content before a suggestion and after
   it. Each on an article approved **after** the release with #1772, a minute after the change in the Doc, by
   opening the issue's page and running the job. An edit is tried both ways, the page first on one article and the
   job first on another, whose page then says _Upraveno po schválení_ too:

   - [ ] the terminal says nothing of `no content to compare a later revision with` when the version is marked. If it
         does for a Doc nobody touched meanwhile, every suggestion would count again;
   - [ ] the same for a Doc with a bulleted and a numbered list, each with a second level;
   - [ ] a word suggested and left open: _Schváleno_, and the folder has the text;
   - [ ] the same suggestion rejected: _Schváleno_ still, and the next run changes nothing;
   - [ ] suggestions of a deleted word, of formatting, of a list, of a new paragraph and inside a table or a
         footnote, each left open and then rejected: _Schváleno_ still;
   - [ ] a suggestion accepted: _Upraveno po schválení_, and the job gives no new text;
   - [ ] a word typed, and on another article only its formatting changed: the same;
   - [ ] a comment added: _Schváleno_ still, and the job gives the text;
   - [ ] a word typed and the job run within a few seconds: no new text with that word. The steps are below;
   - [ ] on a Doc of its own each: an item of a checklist ticked, a watermark, line numbers and a cover picture added.
         One that leaves the article _Schváleno_ is missing from Google's answer: name it in work log 0202 as a limit;
   - [ ] a suggestion in a Doc with a picture: _Upraveno po schválení_, as the app cannot compare a picture.

   An article that turns _Upraveno po schválení_ over an open or a rejected suggestion is a finding: nothing wrong is
   printed, but its authors would be asked again. One that stays _Schváleno_ after an edit is a serious one.

   **An edit made just before the run** (#1777). Drive showed one more than two minutes late on 24 December 2026, so the run
   compares the content instead, and lets the copy of a Doc it cannot compare wait. That the Docs API shows an edit at once is an
   assumption only this check tries. Four approved articles, none with a text in the folder yet: a plain Doc and one with a
   picture to edit, and one of each nobody touches. Their final versions are marked with #1777 or later. Collect
   the last consent and start between :35 and :50, so that no hourly run comes in between.

   - [ ] type a word into the plain Doc and into the one with a picture, and press _Spustit teď_ within two seconds: neither has a text in the
         folder, and the run is in order. The sheet says _Text upraven po schválení…_ at the plain one and nothing at the one
         with a picture. **A text with the typed word in the plain Doc's folder means that the Docs API is late too**: then every
         text has to wait as the one with a picture does (`approvedCopy` in `app/jobs/print-text-copy.server.ts`);
   - [ ] after the same run, the untouched plain Doc has its text in the folder, and the untouched one with a picture
         has none yet and no note in the sheet. The shared drive's bin holds one `waiting_…` copy of each Doc with a picture;
   - [ ] run it again at once: nothing new in the folder, the run is in order, and no second `waiting_…` copy is in the bin. A
         second one means that Drive does not find a file in the bin by its tag, and the text would never come;
   - [ ] run it 35 minutes after the first run: the untouched Doc with a picture has its text in the folder, under the article's name,
         and the edited one has none and the sheet says _Text upraven po schválení…_ at it;
   - [ ] the issue's page shows both edited articles _Upraveno po schválení_.

   **An edit made just before the marking** (#1778). Such an edit is in the PDF, though Drive may list it minutes later. In a Doc
   with a picture, which the app cannot compare, it must not count as made after the approval. Four articles, each
   Doc with a picture, marked with #1778 or later. Write down the minute and second of every edit. Whether Drive then dates the edit by when it was typed, or by when it was written
   down, is an assumption only this check tries:

   - [ ] in the first Doc type a word and press _Označit finální verzi…_ and confirm within a few seconds. The PDF has the word. **One
         without it is a serious finding**: words nobody approved could then go to print;
   - [ ] in the second accept a suggestion instead of typing, and mark it as fast. The PDF has the accepted words;
   - [ ] collect the consents of both, wait until ten minutes after the marking and open the issue's page: both are _Schváleno_, and
         still are when the page is opened again ten minutes later. Within five minutes of a check the page does not ask Drive;
   - [ ] run the job, and again 35 minutes later: both texts are in the folder, with the typed word and the accepted words, and
         the sheet has no note at them;
   - [ ] mark the third, collect its consent, and only then type a word. Ten minutes later the page shows it
         _Upraveno po schválení_, and two runs 35 minutes apart give no text of it;
   - [ ] type into the fourth on a second computer, not the one that runs the app. Turn on offline access for the Doc, in its _Soubor_ menu,
         while connected. Then turn that computer's network off, type a word, see that it stands in the Doc and leave the Doc open. Mark the
         version on the computer with the app, and only then turn the network on. The PDF does not have the word. Collect the consent, and ten minutes later the page shows it
         _Upraveno po schválení_, and no run gives a text of it. **_Schváleno_ is a serious finding**: Drive then dates an edit by
         when it was typed, and the baseline has to go back to `modifiedTime` (work log 0205).

   When one of the first two turns _Upraveno po schválení_, compare the two times of its version in the local database,
   `SELECT article_id, doc_modified_at, doc_revised_at FROM final_versions ORDER BY rowid DESC LIMIT 4`: a `doc_revised_at` later than the moment
   of the edit means that Drive dates an edit by when it wrote it down, and the time of the reading is no help. Write both
   into #1778.

3. Mark a new final version of it, have it approved and run the job, twice with 35 minutes between when its Doc has a
   picture. The text in the folder is the
   new one **under the same link**, with the words of its PDF, its formatting, pictures and footnotes hold, and it
   has no comment either. The link of an artwork and of the text in _Podklady_ opens the right file.
4. An author signs an artwork `=1+1`. _Podklady_ shows `=1+1`, not `2`.
5. An article whose version was replaced before every author agreed, or whose Doc was edited after
   it, gets no new text: its row says _Text upraven po schválení – čeká na nové schválení._, and a
   text already there stays. The row's second sentence says whether that text is the last approved version, an older one, or
   that there is none.
6. Run it again at once: nothing new in the folder, no second copy of anything.
7. _Přejmenovat článek…_ and run it: the article's folder and its text follow the new name.
8. Correct a group's note (_Upravit název a poznámku…_) and run it: _Podklady_ shows the new note
   beside each artwork of the group.
9. Move one `obr-NN` into another article's folder and run it: the picture stays there.
10. `/settings/jobs` lists _Podklady pro tisk_ with its last run.

## The proofreaders' digest

The app builds the morning digest and sends it through the Mailer, every day at 7:00 from its own
schedule. The suite covers what is in it, when it goes and what is recorded; what it cannot cover is
how Gmail shows the e-mail and whether a retry keeps to one message. _Spustit teď_ on
`/settings/jobs/proofreading-digest` runs it at once, so nothing waits for the morning.

**A local app with the Mailer set sends a real digest at 7:00**, or when it starts between 7:00 and
12:00 after missing it, once it has run by the schedule before. Set the address to a test group
before anything else, and take it away when done.

1. In Nastavení › Korektura, set the address to a test group whose mailbox you can read.
2. Hand over two articles in an issue's detail, then press _Spustit teď_. One e-mail
   _Ke korektuře – ‹dnešní datum›_ arrives with both under _Nově předané_, each button leading to
   `/proofreading?article=‹id›`, and the job's history says _Přehled odeslán. Nová předání: 2._ with
   the tester's name.
3. Run it again at once: no e-mail, and the history says _Bez nových nebo zrušených předání
   k oznámení._
4. Cancel one of the two and run it: one e-mail with _Zrušená předání_ and _Stále čekají na
   korekturu_.
5. Stop the Mailer's deployment or break its secret, hand over a third article and run it: the
   history says _Odeslání přehledu se nepodařilo potvrdit._, and the banner stands over every
   screen. Mend it and run again: one e-mail, and the banner goes.

## The comment digest

The job _Připomínky ke článkům_ (`app/jobs/comment-digest.server.ts`) tells the authors of the issues
made in the app of new comments, replies and suggestions in their Docs, one e-mail an author (`20e`).
The suite covers what counts as new, the e-mail and its key; what it cannot cover is what Drive and
Docs return for a Doc on the shared drive, and whether the Mailer's key keeps a retry to one e-mail.
_Spustit teď_ on `/settings/jobs/article-comments` runs it at once. The old
`SCRIPT__Publication__Comment_Digest` under `publikace@` keeps the issues on the Registr's
_Vydání_; the two never see each other's articles.

**A local app with the Mailer set runs it by itself every three hours**, from the next of its times on,
and mails every author of the open issues in its database. Keep only test addresses there.

1. Take an article with two test authors whose mailboxes you can read. As somebody who is not
   its author, add a comment, a reply to it, and a suggestion in its Doc, then press _Spustit teď_.
   Each author gets one e-mail, _Nové připomínky ke článku „‹název›“ – ‹dnešní datum›_, with the
   article and _Otevřít dokument_. `/settings/jobs` shows _Připomínky ke článkům_ with _Poslala
   2 e-maily_.
2. Run it again at once: no e-mail, and the history says _Nic nového k poslání_.
3. Suggest a change of formatting alone, then one inside a table and one in a second tab of the Doc,
   running it after each: every one sends an e-mail.
4. Add a comment, resolve its thread and run it: no e-mail.
5. As one of the authors, add a comment and run it: both authors get the e-mail. Drive never gives
   a comment's author by address, so an author's own comment is told of like anybody's.
6. Give one author new comments in two articles and run it: one e-mail, _Nové připomínky
   k vašim článkům – ‹dnešní datum›_, with both.
7. Break `GAS_MAIL_SEND_SECRET`, add a comment and run it: the run is _S chybou_, and its history
   lists each address with its article under _U 2 e-mailů chybí potvrzení odeslání_. Mend it and
   run again: each author gets one e-mail.
8. Move a Doc with a new comment to the bin, comment in another article's Doc and run it: the authors of
   the other one get their e-mail. Note what became of the first, since nothing says whether Google still
   reads a binned Doc: either its authors are told too, or the run is _S chybou_ and the log names the
   article by its ID. Take the Doc back out and run again: the history is in order.

## Answering a reply from Ke kontrole

The answer goes through the Mailer as a reply in the thread of the consent request (cz.vednemesicnik.publikace#31,
`13d`–`13h`). The Mailer's own live test tried a reply in an article's thread and every refusal;
the suite covers what the app stores and shows. What is left is what only real Gmail shows.

1. Answer an artwork provider's reply that is not „Souhlasím“, from a test address outside
   `vednemesicnik.cz`: the answer lands in the provider's thread with `Re:`, from _Publikace
   Vedneměsíčník_, with the signature, the footer and the quote of the provider's message laid out
   as `13h` draws them.
2. Answer an author's reply on a final version the same way: the thread is the final version's.
3. Reply to the answer from the provider's mailbox and let the reply check run: the card comes back
   with the new message and _Dřívější odpovědi z Publikace (1)_.
4. Stop the Mailer's deployment, answer, start it again and use _Odeslat znovu_: the provider gets
   one e-mail.

## An artwork group

A group is made in the issue detail (cz.vednemesicnik.publikace#133, `12e`) and uploads like an article. The suite runs it on
the fake Drive; what is left is what only the real one shows.

1. _Nová skupina_ with a name and a note: the issue folder gets `Skupiny obrazových děl`, and in
   it the group's folder with `Obrazová díla`, `Licence` and `_meta.json`, whose `kind` is
   `artwork-group` and whose `note` is the note. A second group goes into the same
   `Skupiny obrazových děl`.
2. Open the group's link from another browser: _Ke skupině ‹název›_ and the note under the title.
   Upload and send: the request's subject says _ze skupiny „‹název›“_, the licences land in the
   group's `Licence`, the artworks in its `Obrazová díla`.
3. Reply „Souhlasím“ and let the reply check run: the archived PDF lands in the group's `Licence`.
   Its header names the group under _Skupina obrazových děl_.
4. The Evidence's _Obrazová díla_ has the group's rows with its name and folder within a minute.

## The record

The Registr and each Evidence follow the database through the record queue (cz.vednemesicnik.publikace#111), a pass every
30 s under `publikace.app@`. Nothing on a screen says how far it is; the log does.

1. Once the first issue is complete, within a minute: an `Evidence` in its folder with the lists
   _Články_, _Redakční doložky_ and _Obrazová díla_, their headers dark, their status dropdowns
   in place (_Dopsáno_ among those of _Články_), and _Otevřít Evidenci_ first in the issue's „⋯“.
2. The test Registr has a list _Vydání z aplikace_ with the issue, _Aktivní_ ticked and _ID
   tabulky_ the Evidence. The list _Vydání_ shows no new version in the version history.
3. As a tester who is not `publikace.app@`, try to type into either list: the sheet refuses. The
   log has no `[record] the protection of the list … was put back` after the first write: one
   on every write would mean Google reads a protection back otherwise than the fake does.
4. Create an article, hand it over, mark its final version and upload artworks: each shows in
   the Evidence within a minute, in the states the scripts' Evidences use.
5. Close the issue: _Aktivní_ is cleared. Reopen it: ticked again.
6. Disconnect `publikace.app@` in Nastavení, change something, connect it again: the record
   catches up within a minute, and the log has no failed write in between.
7. Start the app with `REGISTRY_SPREADSHEET_ID` set to an ID the account cannot open and change
   something: the log says `[drive] the Registr was not written`, and the actions still work.
   Start it again with the real ID, and the list catches up.

## Renaming and removing an issue

_Přejmenovat vydání…_ (`12v`) and _Odebrat vydání…_ (`12w`), from the issue's „⋯“ (cz.vednemesicnik.publikace#151). The suite
runs both on the fake Drive; what is left is what only the real one shows.

1. Rename an issue that has one article and one group: the issue folder on the shared drive has
   the new name, `Články`, `_Podklady_pro_tisk` and `Evidence` keep theirs, and the `issue` in the
   article's and the group's `_meta.json` is the new name. Within a minute the Registr's row has
   it too. The old address answers 404, the newsroom's link still opens.
2. Put the group's folder in the bin and rename again: the dialog names the group and nothing
   changed on Drive. Restore the folder.
3. Put a file of your own into `Články` of an empty issue and remove the issue: the dialog names
   the file and the folder stays. Take the file out and remove it again: the issue folder is in
   the shared drive's bin with everything in it, the Registr's row goes within a minute, the
   link draws the page of a link that no longer works, and a new issue of the same name can be
   created.

## Correcting an article

_Přejmenovat článek…_ (`12x`) and _Upravit autory…_ (`12y`), from the article row's „⋯“ (cz.vednemesicnik.publikace#152).
The suite runs both on the fake Drive; what is left is what only the real one shows.

1. Rename an article with a batch whose request went out: the Doc and the article folder have the
   new name, the Doc's text is as it was, `articleName` in `_meta.json` is the new name, and the
   Evidence's row has it within a minute. Reply „Souhlasím“ to the earlier request and let the
   reply check run: the reply is still paired with the batch.
2. Correct an author's address before the final version and add an author: one welcome reaches
   each new address, and nobody else gets anything. `authors` in `_meta.json` follows.
3. After the final version, correct the address of an author who has not agreed: the next run of
   _Žádosti a odpovědi u článků_ sends the request to the corrected address, and a
   reply to the earlier one is no longer paired.

## After the run

- [ ] keep the shared drive `Publikace (test)` and `publikace.app@` in it for the next run, with
      fictional data only: it is the one shared drive beside _Publikace_ the account belongs to;
- [ ] delete `./db/round-trip.sqlite`, and the list _Vydání z aplikace_ from the test Registr,
      which the next run lays out again;
- [ ] write the results into the issue: each check passed, fixed in a commit, or moved to a new
      issue.
