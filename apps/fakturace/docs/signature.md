# The signature

One PNG per person, uploaded on Nastavení → Váš účet, printed above the issuer's name on the
documents that person issues. There is no organisation-wide signature and no fallback to one:
an account with nothing uploaded issues documents with no signature.

It is the only file this app accepts, and the only thing it stores outside the database.
This document explains where the bytes live, why they live there, and what that costs.

## Where the bytes are

The image is stored on disk, keyed by the sha256 of its own content. The database keeps
the key and the original file name — never the image.

```
  Váš účet                     app/data/signature-storage.server.ts
  ┌──────────────┐             ┌───────────────────────────────────┐
  │ drop or pick │             │ readSignatureUpload()             │
  │ look at it   │──bytes────▶ │   non-empty · ≤ 500 kB · PNG magic│
  │ press Nahrát │             │   the only judge; the browser's   │
  │  ≤ 500 kB    │             │   check is a courtesy             │
  └──────────────┘             └────────────────┬──────────────────┘
                                                │ bytes
                                                ▼
                               ┌───────────────────────────────────┐
                               │ storeSignature()                  │
                               │   key = sha256(bytes), hex        │
                               └────────────────┬──────────────────┘
                                                │
                        ┌───────────────────────┴────────────────────┐
                        │                                            │
                        ▼                                            ▼
        db/blobs/<2 hex>/<64 hex>.dat              accounts.signature_key
        db/blobs/<2 hex>/<64 hex>.meta.json        accounts.signature_file_name
        (the bytes; layout is the backend's)       (the reference, 64 chars)
```

The `db/blobs/` layout is `remix/file-storage/fs`'s own business — keys have no
correlation to file names on disk, and the directory is created on first write. Nothing
outside `signature-storage.server.ts` should assume anything about it.

## Why it is not in the database

It used to be, as a `data:` URI in a TEXT column. Base64 inflates bytes by a third, so a
500 kB PNG became ~667 kB of text — and it was copied into three places:

| Where                        | Copies                       |
| ---------------------------- | ---------------------------- |
| `accounts`                   | 1 per person                 |
| `issuing_parties`            | 1 per distinct issuing party |
| `document_versions.snapshot` | **1 per filed PDF**          |

The third is the one that would have hurt. A snapshot is the complete invoice as JSON, and
an invoice carries its `issuer`, so every filed PDF would have embedded its own copy of the
signature. A couple of hundred of them takes the file into the hundreds of megabytes, and
the nightly Drive snapshot is built on the assumption of single-digit ones.

The move happened while `document_versions` still held zero rows, so nothing had to be
migrated — see `db/migrations/20260802073500_signature_on_disk/up.sql`.

## How it reaches the page

Two different consumers need two different forms, and neither one dictates storage.

```
  ┌─────────────────────┐
  │ db/blobs/<key>      │
  └──────────┬──────────┘
             │
     ┌───────┴────────┐
     │                │
     ▼                ▼
  browser           PDF (Apps Script)
  ────────          ─────────────────
  GET /settings/signature/:key        signatureDataUrl(key)
  behind requireEditor()              → data:image/png;base64,…
  Cache-Control:                      built once, at render time
    private, max-age=31536000,
    immutable
```

`immutable` for a year is honest here in a way it usually is not: the key _is_ the content,
so a given URL can never answer with different bytes. `private` because the response sits
behind `requireEditor()` and a shared cache has no business holding a copy.

Google's HTML-to-PDF converter resolves no external images, so the printable document still
needs a `data:` URI — `signatureDataUrl()` builds one from the bytes on disk. That was the
original argument for storing a data URI, and it survives; what changed is that the form the
_renderer_ wants no longer decides the form every row has to _store_.

## The freeze

An invoice copies the issuing party when it is created and never again — except the
signature, which is stamped at issue, from the account that issues. A signature says a named
person issued this document, so a draft carries none at all: whoever prepared it need not be
whoever presses the button. The signature is also the one part of the party that is a
reference rather than a value, so the freeze stores the key.

```
  draft created ── the association's details, no signature
        │
        ▼
  issued ── the issuing account's signature stamped on
        │
        ▼
  hashIssuer(issuer)  ── sha256 over an ordered array including signature?.key
        │
        ▼
  issuing_parties (hash PRIMARY KEY)  ◀──── invoices.issuer_hash
  content-addressed, INSERT OR IGNORE
  append-only: never updated, never deleted
```

Two editors issuing on the same day write two rows and two `issuer_hash` values. That is the
table working, not a defect: the documents print differently, so they are different parties.

At four in the morning nobody is signed in, so Nastavení names an account —
_Za spolek podepisuje_, `settings.signing_account_id`. The scheduler issues under it: its
display name on _Vystavil_, its signature above. With nobody named the tick still issues,
unsigned, and says so in its summary.

What the sheet prints follows three stages, and the last of them is nothing:

| on the document                                          | prints                              |
| -------------------------------------------------------- | ----------------------------------- |
| issued, signature stored                                 | the image above `Vystavil: ⟨jméno⟩` |
| issued, nothing stored                                   | `Vystavil: ⟨jméno⟩`                 |
| a draft, or nobody appointed to sign for the association | neither — and the space is not kept |

Two consequences follow, and both are load-bearing:

**Removing the signature never deletes the file.** Taking it off on Nastavení → Váš účet clears
`accounts.signature_key` only. Every invoice issued while it was set still holds the key, and
deleting the bytes would reach backwards and blank the signature on documents the customer
already has. An orphaned 500 kB PNG is the cheaper mistake. Held by the contract test
_"keeps the signature an issued document was written with after it is removed"_.

**What `hashIssuer` mixes in is not an implementation detail.** It is the address every
issued invoice already holds; change the recipe and every stored invoice points at a row
that no longer exists. Pinned by _"the address an issued invoice files its issuer under"_ in
`app/data/sqlite-invoice-repository.test.ts`.

## Backup

`db/blobs/` is gitignored, like the database, and for the same reason. **The nightly Drive
snapshot has to pick it up alongside `db/fakturace.sqlite`.** Nothing in the repository can
rebuild it, so a restore that takes only the database produces invoices with a blank space
where the signature should be.

This is the one genuinely new failure mode the move introduced. Before it, the database was
the whole of the state.

## Files

| Path                                                     | What it owns                                              |
| -------------------------------------------------------- | --------------------------------------------------------- |
| `app/data/signature-storage.server.ts`                   | the store, the key, reading and writing bytes             |
| `app/domain/public/settings-form.ts`                     | `readSignatureUpload` — whether bytes may be filed at all |
| `app/domain/invoice.ts`                                  | `SignatureImage` = `{ fileName, key }`                    |
| `app/actions/settings/controller.tsx`                    | upload, removal, and the serving route                    |
| `app/actions/invoices/invoice-preview.tsx`               | prints `invoice.issuer.signature`, never `settings`       |
| `db/migrations/20260802073500_signature_on_disk/`        | the bytes leaving the database                            |
| `db/migrations/20260817190000_signature_on_the_account/` | the signature leaving `settings`                          |
