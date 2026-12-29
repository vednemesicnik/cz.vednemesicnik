# Fakturace

The invoices of Vedneměsíčník, z. s.: customers, invoices, corrective documents, payments, and the
standing orders that write an invoice on a schedule. An invoice is issued, sent by e-mail as a PDF or
printed, and watched until it is paid.

The interface is Czech, because the people using it and the documents it produces are. The code is
English. The association is not a VAT payer, so every document says so and nothing here computes VAT.

**Status: not released.** The host serves it behind its release gate, so in production every path
answers 404. The folder is the workspace package
`fakturace`, a Remix 3 app that joined this repository without its history
([log 0229](../../docs/work-log/0229-fakturace-joins-the-repository-as-a-cleaned-working-tree-without-its-history.md)).
Its way to `fakturace.vednemesicnik.cz` is the epic
[#1602](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1602): the shared database
conventions (#1951), the server kit (#1952), the host (#1953), the shared components (#1954) and the go-live (#1956).
Until then the association issues its invoices by an older script. Its issues carry the label
`fakturace` and sit on the board
[Fakturace (5)](https://github.com/orgs/vednemesicnik/projects/5).

How to work on it is in [AGENTS.md](AGENTS.md). The written design: [product](docs/product.md),
[architecture](docs/architecture.md), [security](docs/security.md), [the signature](docs/signature.md), the
[design project](docs/design-project.md) and the [copy context](docs/copy-context.md).

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the association,
`external.test` for everybody else.
