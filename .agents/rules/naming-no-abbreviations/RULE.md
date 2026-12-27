---
name: naming-no-abbreviations
description: |
  Identifiers in full words, in every app, package and script of the repository.

  Trigger for:
  - Naming any variable, function parameter, function, object, import alias or callback argument
  - Reviewing or copying code (incl. AI/tool suggestions) that introduces short abbreviations

  DO NOT trigger for:
  - Framework- or library-dictated names you don't control (e.g. `req`/`res` only if a signature forces them)
  - Established domain acronyms that are clearer than their expansion (e.g. `id`, `url`, `html`, `csrf`, `seo`)
paths:
  - "**/*.{ts,tsx,js,mjs}"
---

# Naming: no abbreviations

## Write identifiers in full

Name variables, parameters, functions and objects with full words, never with one
letter. Short abbreviations are harder to read and force the reader to expand them
mentally.

```ts
// bad
prisma.$transaction(async (tx) => {
  await tx.invoiceLine.deleteMany({ where: { invoiceId } })
})

const res = await fetchArticles()
const btn = document.querySelector("button")
const idx = items.findIndex((i) => i.id === id)

// good
prisma.$transaction(async (transaction) => {
  await transaction.invoiceLine.deleteMany({ where: { invoiceId } })
})

const response = await fetchArticles()
const button = document.querySelector("button")
const index = items.findIndex((item) => item.id === id)
```

The same goes for an import's alias and for the object a function is handed:

```ts
// bad
import { schema as s } from "some-library"
function saveInvoice(db: Database, i: Invoice) {}
it("sends the reminder", async (t) => {})

// good
import { schema } from "some-library"
function saveInvoice(database: Database, invoice: Invoice) {}
it("sends the reminder", async (testContext) => {})
```

### Why

Code is read far more often than it is written. A full name (`transaction`,
`response`, `index`) is self-documenting; an abbreviation (`tx`, `res`, `idx`)
saves a few keystrokes at the cost of readability. This applies to code copied
from AI or tool suggestions too — expand their abbreviations before committing.

### Allowed

Widely understood short forms that are clearer than their expansion stay as-is:
`id`, `url`, `html`, `csrf`, `seo`, `pdf`. So does a lone `_` for
an argument that is not used, and `T` for a type parameter. When in doubt, prefer the
full word.

### What the lint checks

In the Remix apps and the packages they share, oxlint's `eslint/id-length` refuses a one-letter
name, `_` and `T` excepted. It does not check the names of properties. Those, and every other
abbreviation, are the reviewer's to catch.
