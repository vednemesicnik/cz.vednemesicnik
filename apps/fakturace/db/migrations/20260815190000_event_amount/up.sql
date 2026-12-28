/*
 * The money a history entry is about, in hellers, on the entry itself.
 *
 * The payment lines name the payment rather than the document — "Zapsána platba 45 000 Kč —
 * převodem · ⟨jméno⟩" — so the figure is part of the sentence, and a sentence assembled from
 * a static table cannot read it out of the free-text detail. It is also the only place the
 * figure survives `removePayments`, which drops the rows while the trail stays.
 *
 * Null on every kind that is about no money.
 */
ALTER TABLE invoice_events ADD COLUMN amount INTEGER;
