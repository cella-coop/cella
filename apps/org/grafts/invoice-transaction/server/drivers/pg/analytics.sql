-- The invoice-transaction graft's analytical contract: which entry posted
-- which invoice or payment, and on what event, in the invoice's circle.
-- The entry's own circle it leaves out: the journal reads past its
-- circle, by whose its accounts are, so a contract shows no row of it.
CREATE VIEW invoice_transaction.postings AS
SELECT p.entry, p.invoice, p.event, p.payment, i.circle
FROM invoice_transaction.posting p
JOIN invoice.invoices i ON i.id = p.invoice;
COMMENT ON VIEW invoice_transaction.postings IS 'audience: scoped by circle';
