-- Everybody has an address of their own, so what comes from it or is asked at it is about one person.
-- Where two people already have one address, this fails and changes nothing: whose it is, an editor
-- decides in the app that ran before.
CREATE UNIQUE INDEX roster_emails_email ON roster_emails (email);
