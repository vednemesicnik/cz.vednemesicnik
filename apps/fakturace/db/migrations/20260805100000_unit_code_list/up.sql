/*
 * The unit code list, as one settings column.
 *
 * A column rather than a table: the list is short, ordered, and always read and
 * written whole — a settings screen edits it as one textarea, and no invoice ever
 * points at a row of it. Documents keep their own copy of the unit as text, so
 * there is nothing here for a foreign key to protect.
 *
 * JSON text because SQLite has no arrays and the order is part of the value: it is
 * the order the select offers, and the first entry is what a new line starts with.
 * The default is `app/domain/units.ts` DEFAULT_UNITS, spelled out here because a
 * migration cannot import it — if the two ever disagree, the domain wins for new
 * installations and this only ever mattered for the row that already existed.
 */

ALTER TABLE settings ADD COLUMN units TEXT NOT NULL DEFAULT '["ks","hod","den","měs","sada","km","kg","l"]';
