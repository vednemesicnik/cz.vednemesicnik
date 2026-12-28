/*
 * A payment carries no note. `7g · Detail Faktury` took the field off *Zapsat platbu* because
 * nothing ever read the value — no screen and no export, only this column — while the doklad
 * already has a note somebody does read: *Interní poznámka*, on every document and editable from
 * it. A variable symbol from the statement is exactly that kind of message.
 *
 * Irreversible for what was typed: `down.sql` gives the column back empty.
 */
ALTER TABLE payments DROP COLUMN note;
