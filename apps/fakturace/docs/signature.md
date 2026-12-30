# The signature

One PNG per person, uploaded on _Váš podpis_ (`/signature`), printed above the issuer's name on the
documents that person issues. There is no organisation-wide signature and no fallback to one:
a person with nothing uploaded issues documents with no signature.

It is the only file this app accepts. This document explains where the bytes live and why, and what an
issued document keeps of them.

## Where the bytes are

The image is a row of `signatures`, keyed by the sha256 of its own content. Everything that prints or
offers it holds the key and the original file name, never the image.

```
  Váš podpis                   app/domain/public/signature-upload.ts
  ┌──────────────┐             ┌───────────────────────────────────┐
  │ drop or pick │             │ readSignatureUpload()             │
  │ look at it   │──bytes────▶ │   non-empty · ≤ 500 kB · PNG magic│
  │ press Nahrát │             │   the only judge; the browser's   │
  │  ≤ 500 kB    │             │   check is a courtesy             │
  └──────────────┘             └────────────────┬──────────────────┘
                                                │ bytes
                                                ▼
                               ┌───────────────────────────────────┐
                               │ SignatureStore.store()            │
                               │   key = sha256(bytes), hex        │
                               └────────────────┬──────────────────┘
                                                │
                        ┌───────────────────────┴────────────────────┐
                        │                                            │
                        ▼                                            ▼
        signatures                                 people.signature_key
        (key, bytes, stored_at)                    people.signature_file_name
        (the image, once)                          (the reference, 64 chars)
```

## Why a table of its own

**In the database, not beside it**, because there are a few of them, of 500 kB at most, and one file
then carries the whole state: a restore cannot bring back invoices without their signatures. Žádosti
keeps its scans as files beside its database, since each may take 8 MB (log 0208); what decided it
here is in
[log 0230](../../../docs/work-log/0230-fakturace-keeps-signatures-as-rows-reads-in-the-queue-and-knows-a-person-by-address.md).

**In a table of its own, not in the rows that use it**, because the reference is copied and the image
must not be. A snapshot in `document_versions` is the invoice as it stood, as JSON and with its issuer,
so an image inside it would be stored again with every filed PDF.

## How it reaches the page

Two different consumers need two different forms, and neither one dictates storage.

```
  ┌─────────────────────┐
  │ signatures, by key  │
  └──────────┬──────────┘
             │
     ┌───────┴────────┐
     │                │
     ▼                ▼
  browser           PDF (Apps Script)
  ────────          ─────────────────
  GET /signature/:key                 signatureDataUrl(key, store)
  behind requireMember()              → data:image/png;base64,…
  Cache-Control:                      built once, at render time
    private, no-cache + ETag
```

The key _is_ the content, so a given URL can never answer with different bytes, and the `ETag` is the
key: a browser that has the image gets a 304. It asks all the same, since on a shared computer the image
must not be seen once its person signed out. `private` because the response sits behind
`requireMember()` and a shared cache has no business holding a copy.

Google's HTML-to-PDF converter resolves no external images, so the printable document needs a
`data:` URI. `signatureDataUrl()` builds one from the stored bytes; the form the renderer wants does
not decide the form a row keeps.

## The freeze

An invoice copies the issuing party when it is created, and every save of Nastavení copies it
again onto every draft, in the same transaction (`stampOpenDrafts()`). Issuing freezes it and
stamps the signature, from the person who issues. A signature says a named person issued this
document, so a draft carries none at all: whoever prepared it need not be whoever presses the
button. The signature is also the one part of the party that is a reference rather than a value,
so the freeze stores the key.

```
  draft created ── the association's details, no signature
        │          ◀── Nastavení saved: the details copied anew
        ▼
  issued ── the issuing person's signature stamped on
        │
        ▼
  hashIssuer(issuer)  ── sha256 over an ordered array including signature?.key
        │
        ▼
  issuing_parties (hash PRIMARY KEY)  ◀──── invoices.issuer_hash
  content-addressed; a party already there is left as it is
  append-only: never updated, never deleted
```

Two editors issuing on the same day write two rows and two `issuer_hash` values. That is the
table working, not a defect: the documents print differently, so they are different parties.

At four in the morning nobody is signed in, so Nastavení names a person —
_Za spolek podepisuje_, `settings.signing_person_id`. The scheduler issues under them while they are
in one of the groups with access: their display name on _Vystavil_, their signature above. With nobody
named the run still issues, without a name. For somebody in no group it leaves a draft, and
[product.md § Standing orders](product.md#standing-orders) says what it does when nobody can tell.

What the sheet prints follows three stages, and the last of them is nothing:

| on the document                                          | prints                              |
| -------------------------------------------------------- | ----------------------------------- |
| issued, signature stored                                 | the image above `Vystavil: ⟨jméno⟩` |
| issued, nothing stored                                   | `Vystavil: ⟨jméno⟩`                 |
| a draft, or nobody appointed to sign for the association | neither — and the space is not kept |

Two consequences follow, and both are load-bearing:

**Removing or replacing the signature never deletes the image.** _Váš podpis_, and an
administrator in _Podpisy_, change `people.signature_key` only. Every invoice issued while it was set still holds the old key, and
deleting the bytes would blank the signature on documents the customer already has. The database
refuses it as well: `issuing_parties.signature_key` refers to `signatures`. An image that neither a
person nor an issued document signs with goes with the nightly sweep. Held by the cases in `app/data/issuing-parties.server.test.ts` and
`app/jobs/session-sweep.server.test.ts`.

**What `hashIssuer` mixes in is not an implementation detail.** It is the address every
issued invoice already holds; change the recipe and every stored invoice points at a row
that no longer exists. Pinned by _"has the key it has always had"_ in
`app/data/issuing-parties.server.test.ts`.

## Backup

There is nothing beside the database to back up: a copy of it, which the host makes every night, holds
every image an issued document refers to.

## Files

| Path                                       | What it owns                                              |
| ------------------------------------------ | --------------------------------------------------------- |
| `app/data/signatures.server.ts`            | the store, the key, the `data:` URI                       |
| `app/data/people.server.ts`                | whose signature it is now                                 |
| `app/data/issuing-parties.server.ts`       | the signature an issued document keeps, and `hashIssuer`  |
| `app/domain/public/signature-upload.ts`    | `readSignatureUpload` — whether bytes may be filed at all |
| `app/domain/invoice.ts`                    | `SignatureImage` = `{ fileName, key }`                    |
| `app/actions/signature/`                   | the page, upload, removal, and the serving route          |
| `app/actions/invoices/invoice-preview.tsx` | prints `invoice.issuer.signature`, never `settings`       |
