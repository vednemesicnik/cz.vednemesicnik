/*
 * The day an invoice was issued with the print landing — what `5d`'s *Vytištěno* band waits on.
 *
 * A date and nothing else: the handover it waits for is an ordinary send made in person, which
 * already has `sent_on`, `sent_via` and its history line, so nothing about it needs a column here.
 */
ALTER TABLE invoices ADD COLUMN printed_on TEXT;
