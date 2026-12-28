/*
 * The letterhead a version was rendered with, dropped — because there is only ever one.
 *
 * The column named a choice between `Doklad CZ` 6a and 6b's variant with the
 * association's logo. That variant is not being built: a logo on an invoice is decoration
 * on a document that has no use for one, so it is cancelled rather than left pending.
 *
 * With one letterhead the column carries no information — every row of every database
 * says `default` — and it would not have caught a future change of layout either, since
 * that layout would still be called `default`. A version's snapshot alone reproduces the
 * document. If a second layout is ever drawn, a column naming it comes back then, saying
 * something true about the rows written after it.
 */
ALTER TABLE document_versions DROP COLUMN template;
